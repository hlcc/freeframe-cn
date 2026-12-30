"""HDR sources are tone-mapped to Rec.709 SDR in the review-stream transcode.

The pipeline already has the zscale -> tonemap -> zscale graph for tagged
PQ/HLG sources; these tests pin it (and its Rec.709 output tags) and cover the
case that caused washed-out HDR uploads: a deep-colour file whose transfer tag
was dropped in an export. It is inferred from HDR10 frame metadata or a BT.2020
signal, and the filter graph spells out the input tags so zscale can still
convert the picture.
"""
import pytest

from packages.transcoder.ffmpeg_transcoder import (
    _frame_has_hdr_metadata,
    _hdr_probe_needed,
    _thumbnail_filter,
    _untagged_hdr_transfer,
)
from apps.api.tests.test_source_copy import _transcode

_PQ = {
    "codec_name": "hevc", "pix_fmt": "yuv420p10le",
    "color_transfer": "smpte2084", "color_primaries": "bt2020",
    "color_space": "bt2020nc",
}
_HLG = {
    "codec_name": "hevc", "pix_fmt": "yuv420p10le",
    "color_transfer": "arib-std-b67", "color_primaries": "bt2020",
    "color_space": "bt2020nc",
}
_SDR_WIDE_GAMUT = {
    "codec_name": "hevc", "pix_fmt": "yuv420p10le",
    "color_transfer": "bt709", "color_primaries": "bt2020",
    "color_space": "bt2020nc",
}
_TONE_MAPPED = (
    "zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,"
    "tonemap=tonemap=mobius:desat=0,zscale=t=bt709:m=bt709:r=tv"
)


def _graph(cmd):
    return cmd[cmd.index("-filter_complex") + 1]


def _color_args(cmd, stream_index):
    return {
        key: cmd[cmd.index(f"-{key}:v:{stream_index}") + 1]
        for key in ("color_primaries", "color_trc", "colorspace")
    }


# ── tagged HDR: the chain is present and the output is tagged Rec.709 SDR ─────

@pytest.mark.parametrize("stream, label", [(_PQ, "pq"), (_HLG, "hlg")])
def test_tagged_hdr_is_tone_mapped_to_rec709_sdr(stream, label):
    cmd, _, _ = _transcode(["1080p", "720p"], video_stream=stream)
    graph = _graph(cmd)

    assert graph.startswith("[0:V:0]format=p010,zscale="), graph
    assert _TONE_MAPPED in graph
    for i in range(2):
        assert _color_args(cmd, i) == {
            "color_primaries": "bt709", "color_trc": "bt709", "colorspace": "bt709",
        }
    assert "-color_primaries:v:2" not in cmd
    # default TRANSCODER_OUTPUT is 8-bit H.264: the most compatible SDR form
    assert cmd[cmd.index("-pix_fmt:v:0") + 1] == "yuv420p"


def test_tagged_hdr_does_not_get_the_frame_metadata_probe():
    _, _, commands = _transcode(["1080p"], video_stream=_PQ)
    assert not any("-show_frames" in c for c in commands)


def test_sdr_wide_gamut_is_not_tone_mapped():
    # BT.2020 primaries + a real SDR (bt709) transfer is SDR wide-gamut, not
    # HDR: it must not be tone-mapped or re-tagged.
    cmd, _, _ = _transcode(["1080p"], video_stream=_SDR_WIDE_GAMUT)
    graph = _graph(cmd)

    assert "zscale" not in graph and "tonemap" not in graph
    assert "-color_primaries:v:0" not in cmd


def test_preserve_keeps_the_hdr_transfer(monkeypatch):
    monkeypatch.setenv("TRANSCODER_HDR", "preserve")
    cmd, _, _ = _transcode(["1080p"], video_stream=_PQ)
    graph = _graph(cmd)

    assert "tonemap" not in graph and "zscale" not in graph
    assert _color_args(cmd, 0) == {
        "color_primaries": "bt2020", "color_trc": "smpte2084", "colorspace": "bt2020nc",
    }


# ── untagged deep-colour HDR: inferred so it is not re-encoded as SDR ───────

def test_untagged_bt2020_deep_colour_is_inferred_as_hlg():
    stream = {
        "codec_name": "hevc", "pix_fmt": "yuv420p10le", "color_space": "bt2020nc",
    }
    cmd, _, commands = _transcode(
        ["1080p"], video_stream=stream, frame_side_data=[],
    )
    graph = _graph(cmd)

    assert any("-show_frames" in c for c in commands), "missing frame metadata probe"
    assert "zscale=pin=bt2020:tin=arib-std-b67:min=bt2020nc:" in graph
    assert "tonemap=tonemap=mobius" in graph
    assert _color_args(cmd, 0) == {
        "color_primaries": "bt709", "color_trc": "bt709", "colorspace": "bt709",
    }


def test_untagged_deep_colour_with_hdr10_metadata_is_inferred_as_pq():
    stream = {"codec_name": "hevc", "pix_fmt": "yuv420p10le"}
    cmd, _, _ = _transcode(
        ["1080p"], video_stream=stream,
        frame_side_data=[{"side_data_type": "Mastering display metadata"}],
    )
    graph = _graph(cmd)

    assert "zscale=pin=bt2020:tin=smpte2084:min=bt2020nc:" in graph
    assert _color_args(cmd, 0)["color_trc"] == "bt709"


def test_untagged_deep_colour_without_an_hdr_signal_stays_sdr():
    stream = {"codec_name": "prores", "pix_fmt": "yuv422p10le"}
    cmd, _, commands = _transcode(
        ["1080p"], video_stream=stream, frame_side_data=[],
    )
    graph = _graph(cmd)

    assert any("-show_frames" in c for c in commands), "the ambiguous stream was not probed"
    assert "zscale" not in graph and "tonemap" not in graph
    assert "-color_primaries:v:0" not in cmd


def test_a_frame_side_data_list_recognises_hdr10_metadata():
    assert _frame_has_hdr_metadata({
        "frames": [{
            "side_data_list": [
                {"side_data_type": "Content light level metadata"},
                {"side_data_type": "Mastering display metadata"},
            ],
        }],
    })
    assert not _frame_has_hdr_metadata({"frames": [{"side_data_list": []}]})


def test_ambiguous_probe_is_only_for_deep_colour_without_a_transfer():
    assert _hdr_probe_needed({"pix_fmt": "yuv420p10le"})
    assert _hdr_probe_needed({"pix_fmt": "yuv420p10le", "color_transfer": "unknown"})
    assert not _hdr_probe_needed({"pix_fmt": "yuv420p"})  # 8-bit: leave it alone
    assert not _hdr_probe_needed({"pix_fmt": "yuv420p10le", "color_transfer": "bt709"})
    assert not _hdr_probe_needed({"pix_fmt": "yuv420p10le", "color_transfer": "smpte2084"})
    assert not _hdr_probe_needed({"pix_fmt": "nv12"})  # nv12 is 8-bit, not "12"


def test_untagged_inference_prefers_hdr10_metadata_over_bt2020():
    stream = {"pix_fmt": "yuv420p10le", "color_space": "bt2020nc"}
    assert _untagged_hdr_transfer(stream, has_frame_metadata=True) == "smpte2084"
    assert _untagged_hdr_transfer(stream, has_frame_metadata=False) == "arib-std-b67"
    assert _untagged_hdr_transfer({"pix_fmt": "yuv420p10le"}, has_frame_metadata=False) is None


# ── thumbnail filter shares the same mapping ───────────────────────────────

def test_thumbnail_filter_uses_the_explicit_chain_for_an_inferred_transfer():
    vf = _thumbnail_filter(True, False, hdr_transfer="arib-std-b67")
    assert "format=p010,zscale=pin=bt2020:tin=arib-std-b67:min=bt2020nc:" in vf
    assert "tonemap=tonemap=mobius" in vf
    # Tagged HDR keeps the metadata-driven chain byte for byte.
    assert _TONE_MAPPED in _thumbnail_filter(True, False)


def test_untagged_hlg_preserve_uses_the_inferred_transfer_tag(monkeypatch):
    monkeypatch.setenv("TRANSCODER_HDR", "preserve")
    stream = {"codec_name": "hevc", "pix_fmt": "yuv420p10le", "color_space": "bt2020nc"}
    cmd, _, _ = _transcode(["1080p"], video_stream=stream, frame_side_data=[])

    assert "tonemap" not in _graph(cmd)
    assert _color_args(cmd, 0) == {
        "color_primaries": "bt2020", "color_trc": "arib-std-b67", "colorspace": "bt2020nc",
    }

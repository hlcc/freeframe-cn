import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SWRConfig, useSWRConfig } from 'swr'
import { VersionFieldsDetails } from '../version-fields'
import { verdictsKey } from '@/lib/verdicts'
import type { AssetVersion, User, Verdict, VerdictValue } from '@/types'

const { api } = vi.hoisted(() => ({ api: { get: vi.fn() } }))

vi.mock('@/lib/api', () => ({ api }))

type Version = Pick<AssetVersion, 'id' | 'created_by'>

const V1: Version = { id: 'v1', created_by: 'u1' }
const V2: Version = { id: 'v2', created_by: 'u2' }

function makeUser(id: string, name: string): User {
  return {
    id,
    email: `${id}@example.com`,
    name,
    avatar_url: null,
    avatar_color: null,
    status: 'active',
    is_superadmin: false,
    email_verified: true,
    preferences: {},
    created_at: '2026-01-01T00:00:00Z',
    deleted_at: null,
  }
}

function makeVerdict(partial: Partial<Verdict> & { id: string; status: VerdictValue }): Verdict {
  return {
    version_id: 'v1',
    note: null,
    created_at: '2026-11-18T10:00:00Z',
    updated_at: '2026-11-18T10:00:00Z',
    who: { kind: 'team', name: 'Priya', avatar_url: null, avatar_color: null, is_guest: false },
    via_link_title: null,
    is_mine: false,
    ...partial,
  }
}

const users = (id: string, name: string) => [makeUser(id, name)]

/** What `GET` answers, by path. Anything not listed has nothing to return. */
let served: Record<string, unknown>
/** One SWR cache for a test, shared across rerenders so version switches are real. */
let cache: Map<string, any>

beforeEach(() => {
  vi.clearAllMocks()
  served = {}
  cache = new Map()
  api.get.mockImplementation(async (path: string) => served[path] ?? [])
})

/** A fresh SWR cache provider, like the app's own cache. */
function ui(version: Version | null, assetId = 'a1') {
  return (
    <SWRConfig
      value={{ provider: () => cache, dedupingInterval: 0, shouldRetryOnError: false }}
    >
      <VersionFieldsDetails assetId={assetId} version={version} />
    </SWRConfig>
  )
}

function renderFields(version: Version | null = V1, assetId = 'a1') {
  return render(ui(version, assetId))
}

function uploaderRow() {
  return screen.getByTestId('version-uploader-field')
}

function statusRow() {
  return screen.getByTestId('version-review-status-field')
}

describe('VersionFieldsDetails', () => {
  describe('the Fields rows', () => {
    it('labels the rows Uploader and Review status', async () => {
      served['/users?ids=u1'] = users('u1', 'Priya')
      served[verdictsKey('a1', 'v1')] = []
      renderFields()

      expect(screen.getByText('Uploader')).toBeInTheDocument()
      expect(screen.getByText('Review status')).toBeInTheDocument()
      await within(uploaderRow()).findByText('Priya')
      expect(within(statusRow()).getByText('Pending review')).toBeInTheDocument()
    })

    it('renders nothing and fetches nothing without a version', () => {
      const { container } = renderFields(null)

      expect(container).toBeEmptyDOMElement()
      expect(api.get).not.toHaveBeenCalled()
    })
  })

  describe('review status', () => {
    it('is Pending review in the tertiary tone when the version has no verdicts', async () => {
      served['/users?ids=u1'] = users('u1', 'Priya')
      served[verdictsKey('a1', 'v1')] = []
      renderFields()

      const status = await within(statusRow()).findByText('Pending review')
      expect(status).toHaveClass('text-text-tertiary')
      expect(status).not.toHaveClass('text-status-success')
      expect(status).not.toHaveClass('text-status-warning')
      expect(status).not.toHaveClass('text-status-error')
    })

    it('shows a placeholder until the verdicts load', async () => {
      let resolveVerdicts!: (value: Verdict[]) => void
      api.get.mockImplementation((path: string) => {
        if (path === verdictsKey('a1', 'v1')) {
          return new Promise<Verdict[]>((resolve) => {
            resolveVerdicts = resolve
          })
        }
        return Promise.resolve([])
      })
      renderFields()

      expect(within(statusRow()).getByText('…')).toBeInTheDocument()
      expect(api.get).toHaveBeenCalledWith(verdictsKey('a1', 'v1'))

      resolveVerdicts([])
      expect(await within(statusRow()).findByText('Pending review')).toBeInTheDocument()
    })

    it.each<{
      statuses: VerdictValue[]
      label: string
      tone: string
      toneClass: string
    }>([
      {
        statuses: ['approved'],
        label: 'Approved',
        tone: 'approved',
        toneClass: 'text-status-success',
      },
      {
        statuses: ['approved', 'changes_requested'],
        label: 'Changes needed',
        tone: 'changes',
        toneClass: 'text-status-warning',
      },
      {
        statuses: ['approved', 'changes_requested', 'rejected'],
        label: 'Rejected',
        tone: 'rejected',
        toneClass: 'text-status-error',
      },
    ])(
      'reads $statuses as $label in its tone colour',
      async ({ statuses, label, tone, toneClass }) => {
        served[verdictsKey('a1', 'v1')] = statuses.map((status, index) =>
          makeVerdict({ id: `verdict-${index}`, status }),
        )
        renderFields()

        const status = await within(statusRow()).findByText(label)
        expect(status).toHaveClass(toneClass)
        expect(status).toHaveAttribute('data-tone', tone)
      },
    )

    it('lets any rejection win even when it is listed last', async () => {
      served[verdictsKey('a1', 'v1')] = [
        makeVerdict({ id: 'a', status: 'approved' }),
        makeVerdict({ id: 'b', status: 'changes_requested' }),
        makeVerdict({ id: 'c', status: 'rejected' }),
      ]
      renderFields()

      const status = await within(statusRow()).findByText('Rejected')
      expect(status).toHaveClass('text-status-error')
    })

    it('lets a request for changes beat an approval listed after it', async () => {
      served[verdictsKey('a1', 'v1')] = [
        makeVerdict({ id: 'a', status: 'changes_requested' }),
        makeVerdict({ id: 'b', status: 'approved' }),
      ]
      renderFields()

      const status = await within(statusRow()).findByText('Changes needed')
      expect(status).toHaveClass('text-status-warning')
    })
  })

  describe('uploader', () => {
    it('resolves the name from /users?ids=<created_by>, with a placeholder while it loads', async () => {
      let resolveUsers!: (value: User[]) => void
      api.get.mockImplementation((path: string) => {
        if (path === '/users?ids=u1') {
          return new Promise<User[]>((resolve) => {
            resolveUsers = resolve
          })
        }
        return Promise.resolve([])
      })
      renderFields()

      expect(within(uploaderRow()).getByText('…')).toBeInTheDocument()
      expect(api.get).toHaveBeenCalledWith('/users?ids=u1')

      resolveUsers(users('u1', 'Priya'))
      expect(await within(uploaderRow()).findByText('Priya')).toBeInTheDocument()
      expect(within(uploaderRow()).queryByText('…')).not.toBeInTheDocument()
    })

    it('shows Unknown when the deleted user is no longer returned', async () => {
      served['/users?ids=u1'] = []
      served[verdictsKey('a1', 'v1')] = []
      renderFields()

      expect(await within(uploaderRow()).findByText('Unknown')).toBeInTheDocument()
      expect(await within(statusRow()).findByText('Pending review')).toBeInTheDocument()
    })

    it('shows Unknown when the users request fails', async () => {
      api.get.mockImplementation((path: string) => {
        if (path.startsWith('/users?')) return Promise.reject(new Error('request failed'))
        return Promise.resolve([])
      })
      renderFields()

      expect(await within(uploaderRow()).findByText('Unknown')).toBeInTheDocument()
    })
  })

  describe('binding to the version on screen', () => {
    it('reads verdicts and uploader for the version it is given and follows a switch', async () => {
      served[verdictsKey('a1', 'v1')] = [makeVerdict({ id: 'a', status: 'approved' })]
      served[verdictsKey('a1', 'v2')] = [
        makeVerdict({ id: 'b', status: 'rejected', version_id: 'v2' }),
      ]
      served['/users?ids=u1'] = users('u1', 'Priya')
      served['/users?ids=u2'] = users('u2', 'Dana')

      const { rerender } = renderFields(V1)

      expect(await within(statusRow()).findByText('Approved')).toBeInTheDocument()
      expect(await within(uploaderRow()).findByText('Priya')).toBeInTheDocument()
      expect(api.get).toHaveBeenCalledWith(verdictsKey('a1', 'v1'))
      expect(api.get).toHaveBeenCalledWith('/users?ids=u1')
      expect(api.get).not.toHaveBeenCalledWith(verdictsKey('a1', 'v2'))
      expect(api.get).not.toHaveBeenCalledWith('/users?ids=u2')

      rerender(ui(V2))

      expect(await within(statusRow()).findByText('Rejected')).toBeInTheDocument()
      expect(await within(uploaderRow()).findByText('Dana')).toBeInTheDocument()
      expect(api.get).toHaveBeenCalledWith(verdictsKey('a1', 'v2'))
      expect(api.get).toHaveBeenCalledWith('/users?ids=u2')
      expect(within(statusRow()).queryByText('Approved')).not.toBeInTheDocument()
      expect(within(uploaderRow()).queryByText('Priya')).not.toBeInTheDocument()
    })

    it('keys the verdicts on the asset as well as the version', async () => {
      served[verdictsKey('a2', 'v1')] = [makeVerdict({ id: 'a', status: 'approved' })]
      renderFields(V1, 'a2')

      expect(await within(statusRow()).findByText('Approved')).toBeInTheDocument()
      expect(api.get).toHaveBeenCalledWith(verdictsKey('a2', 'v1'))
    })

    it('updates when the shared verdicts key is revalidated, as an SSE approval event does', async () => {
      served[verdictsKey('a1', 'v1')] = []
      const user = userEvent.setup()

      function Revalidate() {
        const { mutate } = useSWRConfig()
        return (
          <button
            type="button"
            onClick={() =>
              void mutate(
                verdictsKey('a1', 'v1'),
                [makeVerdict({ id: 'a', status: 'changes_requested' })],
                { revalidate: false },
              )
            }
          >
            Revalidate verdicts
          </button>
        )
      }

      render(
        <SWRConfig
          value={{ provider: () => cache, dedupingInterval: 0, shouldRetryOnError: false }}
        >
          <VersionFieldsDetails assetId="a1" version={V1} />
          <Revalidate />
        </SWRConfig>,
      )

      expect(await within(statusRow()).findByText('Pending review')).toBeInTheDocument()

      await user.click(screen.getByRole('button', { name: 'Revalidate verdicts' }))

      const status = await within(statusRow()).findByText('Changes needed')
      expect(status).toHaveClass('text-status-warning')
    })
  })
})

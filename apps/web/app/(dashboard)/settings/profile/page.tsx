'use client'

import * as React from 'react'
import { User } from 'lucide-react'
import { useAuthStore } from '@/stores/auth-store'
import { api } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ProfileAvatarEditor } from '@/components/settings/profile-avatar-editor'
import { setTokens } from '@/lib/auth'
import { useT } from '@/i18n'

export default function ProfilePage() {
  const t = useT()
  const { user, fetchUser } = useAuthStore()

  const [name, setName] = React.useState(user?.name ?? '')
  const [isSavingProfile, setIsSavingProfile] = React.useState(false)
  const [profileError, setProfileError] = React.useState('')
  const [profileSuccess, setProfileSuccess] = React.useState(false)

  const [currentPassword, setCurrentPassword] = React.useState('')
  const [newPassword, setNewPassword] = React.useState('')
  const [confirmPassword, setConfirmPassword] = React.useState('')
  const [isSavingPassword, setIsSavingPassword] = React.useState(false)
  const [passwordError, setPasswordError] = React.useState('')
  const [passwordSuccess, setPasswordSuccess] = React.useState(false)

  // Sync name when user loads
  React.useEffect(() => {
    if (user?.name) setName(user.name)
  }, [user?.name])

  async function handleProfileSave(e: React.FormEvent) {
    e.preventDefault()
    setProfileError('')
    setProfileSuccess(false)
    if (!name.trim()) {
      setProfileError(t('Name is required'))
      return
    }
    setIsSavingProfile(true)
    try {
      await api.patch(`/users/${user?.id}`, { name: name.trim() })
      await fetchUser()
      setProfileSuccess(true)
      setTimeout(() => setProfileSuccess(false), 3000)
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : t('Failed to save profile')
      setProfileError(message)
    } finally {
      setIsSavingProfile(false)
    }
  }

  async function handlePasswordSave(e: React.FormEvent) {
    e.preventDefault()
    setPasswordError('')
    setPasswordSuccess(false)

    if (!currentPassword || !newPassword || !confirmPassword) {
      setPasswordError(t('All fields are required'))
      return
    }
    if (newPassword.length < 8) {
      setPasswordError(t('Password must be at least 8 characters'))
      return
    }
    if (newPassword !== confirmPassword) {
      setPasswordError(t('Passwords do not match'))
      return
    }

    setIsSavingPassword(true)
    try {
      const response = await api.patch<{ access_token: string; refresh_token?: string }>('/auth/change-password', {
        current_password: currentPassword,
        new_password: newPassword,
      })
      setTokens(response.access_token, response.refresh_token)

      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setPasswordSuccess(true)
      setTimeout(() => setPasswordSuccess(false), 3000)
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : t('Failed to change password')
      setPasswordError(message)
    } finally {
      setIsSavingPassword(false)
    }
  }

  return (
    <div className="p-6 max-w-xl space-y-8">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-muted">
          <User className="h-5 w-5 text-text-primary" />
        </div>
        <div>
          <h2 className="text-lg font-semibold text-text-primary">{t("Profile")}</h2>
          <p className="text-sm text-text-secondary">
            {t("Manage your profile and account settings")}
          </p>
        </div>
      </div>

      {/* Profile section */}
      <section className="space-y-4">
        <h3 className="text-sm font-semibold text-text-primary border-b border-border pb-2">
          {t("Profile")}
        </h3>

        <ProfileAvatarEditor />

        <form onSubmit={handleProfileSave} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="name" className="text-xs font-medium text-text-secondary">
              {t("Full Name")}
            </label>
            <Input
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("Your name")}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="email" className="text-xs font-medium text-text-secondary">
              {t("Email")}
            </label>
            <Input
              id="email"
              value={user?.email ?? ''}
              disabled
              className="opacity-60 cursor-not-allowed"
            />
            <p className="text-2xs text-text-tertiary">
              {t("Email cannot be changed. Contact your admin for help.")}
            </p>
          </div>

          {profileError && (
            <p className="text-xs text-status-error">{profileError}</p>
          )}
          {profileSuccess && (
            <p className="text-xs text-status-success">{t("Profile saved successfully.")}</p>
          )}

          <Button type="submit" variant="primary" size="sm" loading={isSavingProfile}>
            {t("Save Profile")}
          </Button>
        </form>
      </section>

      {/* Password section */}
      <section className="space-y-4">
        <h3 className="text-sm font-semibold text-text-primary border-b border-border pb-2">
          {t("Change Password")}
        </h3>

        <form onSubmit={handlePasswordSave} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="currentPassword" className="text-xs font-medium text-text-secondary">
              {t("Current Password")}
            </label>
            <Input
              id="currentPassword"
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder={t("Enter current password")}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="newPassword" className="text-xs font-medium text-text-secondary">
              {t("New Password")}
            </label>
            <Input
              id="newPassword"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder={t("Min 8 characters")}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="confirmPassword" className="text-xs font-medium text-text-secondary">
              {t("Confirm New Password")}
            </label>
            <Input
              id="confirmPassword"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder={t("Repeat new password")}
            />
          </div>

          {passwordError && (
            <p className="text-xs text-status-error">{passwordError}</p>
          )}
          {passwordSuccess && (
            <p className="text-xs text-status-success">{t("Password changed successfully.")}</p>
          )}

          <Button
            type="submit"
            variant="secondary"
            size="sm"
            loading={isSavingPassword}
          >
            {t("Change Password")}
          </Button>
        </form>
      </section>
    </div>
  )
}

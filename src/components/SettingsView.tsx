import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogOut,
  PackagePlus,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import type { RestockRecord } from '../types';
import { sortByNewest } from '../utils/export';
import { formatNGN, formatStockDisplay } from '../utils/format';

interface SettingsViewProps {
  restockLogs: RestockRecord[];
  userEmail?: string;
  onSignOut: () => void;
}

const MIN_PASSWORD_LENGTH = 8;

export function SettingsView({
  restockLogs,
  userEmail,
  onSignOut,
}: SettingsViewProps) {
  const sortedLogs = sortByNewest(restockLogs);

  const [isPasswordOpen, setIsPasswordOpen] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [updatingPassword, setUpdatingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [passwordSuccess, setPasswordSuccess] = useState('');

  const resetPasswordFields = () => {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setShowCurrent(false);
    setShowNew(false);
    setShowConfirm(false);
    setPasswordError('');
  };

  const handleTogglePasswordForm = () => {
    if (isPasswordOpen) {
      resetPasswordFields();
      setIsPasswordOpen(false);
    } else {
      setPasswordError('');
      setPasswordSuccess('');
      setIsPasswordOpen(true);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError('');
    setPasswordSuccess('');

    if (!currentPassword) {
      setPasswordError('Enter your current password.');
      return;
    }
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      setPasswordError(
        `New password must be at least ${MIN_PASSWORD_LENGTH} characters.`
      );
      return;
    }
    if (newPassword === currentPassword) {
      setPasswordError('New password must be different from your current password.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New password and confirmation do not match.');
      return;
    }

    setUpdatingPassword(true);
    try {
      // Re-verify current password before updating when email is available
      if (userEmail) {
        const { error: verifyError } = await supabase.auth.signInWithPassword({
          email: userEmail,
          password: currentPassword,
        });
        if (verifyError) {
          setPasswordError('Current password is incorrect.');
          return;
        }
      }

      const { error: updateError } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (updateError) {
        setPasswordError(updateError.message || 'Could not update password.');
        return;
      }

      resetPasswordFields();
      setPasswordSuccess('Password updated successfully.');
      setIsPasswordOpen(false);
    } catch {
      setPasswordError('Unable to reach authentication service. Please try again.');
    } finally {
      setUpdatingPassword(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Restock History Card */}
      <div className="rounded-3xl border border-slate-200/75 bg-white p-5 shadow-[0_1px_3px_rgba(16,24,40,0.04)]">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
            <PackagePlus className="h-4.5 w-4.5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#111315]">
              Restock History ({sortedLogs.length})
            </h2>
            <p className="text-xs text-slate-500">
              Logged supplier deliveries, quantities &amp; amounts paid
            </p>
          </div>
        </div>

        <div className="mt-4">
          {sortedLogs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500">
              No restock entries logged yet. Use <strong>Restock</strong> in Inventory to log deliveries.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {sortedLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs"
                >
                  <div>
                    <div className="font-bold text-[#111315]">
                      {log.product_name}{' '}
                      <span className="ml-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                        +{formatStockDisplay(log.quantity_added, 1, false, log.unit)}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500">
                      {log.date}
                      {log.supplier_name ? ` • Supplier: ${log.supplier_name}` : ''}
                    </div>
                  </div>
                  {log.amount_paid !== undefined && (
                    <span className="font-extrabold text-[#111315] tabular-nums">
                      {formatNGN(log.amount_paid)}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Change Password Card */}
      <div className="rounded-3xl border border-slate-200/75 bg-white p-5 shadow-[0_1px_3px_rgba(16,24,40,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-[#2563EB]">
              <Lock className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#111315]">Change Password</h2>
              <p className="text-xs text-slate-500">
                Update your account password securely
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleTogglePasswordForm}
            className={`inline-flex items-center justify-center rounded-xl px-4 py-2 text-xs font-bold transition active:scale-[0.99] ${
              isPasswordOpen
                ? 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                : 'bg-[#2563EB] text-white shadow-sm shadow-blue-600/20 hover:bg-[#1D4ED8]'
            }`}
          >
            {isPasswordOpen ? 'Cancel' : 'Update Password'}
          </button>
        </div>

        {passwordSuccess && !isPasswordOpen && (
          <div className="mt-4 flex max-w-md items-start gap-2 rounded-2xl bg-emerald-50 px-3.5 py-3 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{passwordSuccess}</span>
          </div>
        )}

        {isPasswordOpen && (
          <form onSubmit={handleChangePassword} className="mt-4 max-w-md space-y-3.5 border-t border-slate-100 pt-4">
            {passwordError && (
              <div className="flex items-start gap-2 rounded-2xl bg-rose-50 px-3.5 py-3 text-xs font-semibold text-rose-700 ring-1 ring-rose-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{passwordError}</span>
              </div>
            )}

            {passwordSuccess && (
              <div className="flex items-start gap-2 rounded-2xl bg-emerald-50 px-3.5 py-3 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{passwordSuccess}</span>
              </div>
            )}

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              Current Password
            </label>
            <div className="relative">
              <input
                type={showCurrent ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => {
                  setCurrentPassword(e.target.value);
                  setPasswordError('');
                  setPasswordSuccess('');
                }}
                placeholder="Enter current password"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-3.5 pr-10 text-sm font-medium text-[#111315] placeholder:text-slate-400 transition focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-600/10"
              />
              <button
                type="button"
                onClick={() => setShowCurrent((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                aria-label={showCurrent ? 'Hide current password' : 'Show current password'}
              >
                {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              New Password
            </label>
            <div className="relative">
              <input
                type={showNew ? 'text' : 'password'}
                required
                minLength={MIN_PASSWORD_LENGTH}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  setPasswordError('');
                  setPasswordSuccess('');
                }}
                placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-3.5 pr-10 text-sm font-medium text-[#111315] placeholder:text-slate-400 transition focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-600/10"
              />
              <button
                type="button"
                onClick={() => setShowNew((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                aria-label={showNew ? 'Hide new password' : 'Show new password'}
              >
                {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              Confirm New Password
            </label>
            <div className="relative">
              <input
                type={showConfirm ? 'text' : 'password'}
                required
                minLength={MIN_PASSWORD_LENGTH}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  setPasswordError('');
                  setPasswordSuccess('');
                }}
                placeholder="Re-enter new password"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-3.5 pr-10 text-sm font-medium text-[#111315] placeholder:text-slate-400 transition focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-600/10"
              />
              <button
                type="button"
                onClick={() => setShowConfirm((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
              >
                {showConfirm ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="submit"
              disabled={updatingPassword}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-5 py-2.5 text-xs font-bold text-white shadow-sm shadow-blue-600/20 transition hover:bg-[#1D4ED8] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {updatingPassword ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Updating Password...</span>
                </>
              ) : (
                <span>Update Password</span>
              )}
            </button>
            <button
              type="button"
              onClick={handleTogglePasswordForm}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-600 transition hover:bg-slate-50"
            >
              Cancel
            </button>
          </div>
        </form>
        )}
      </div>

      {/* Account Session Card */}
      <div className="rounded-3xl border border-slate-200/75 bg-white p-5 shadow-[0_1px_3px_rgba(16,24,40,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-[#111315]">Account Session</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {userEmail ? `Signed in as ${userEmail}` : 'Authenticated Zaib staff session'}
            </p>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-700 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );
}

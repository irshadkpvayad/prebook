import React, { useEffect, useState } from 'react';
import {
  KeyRound,
  Loader2,
  Mail,
  Shield,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  addAdminByUid,
  addAdminWithCredentials,
  inviteAdminByEmail,
  removeAdmin,
  removeAdminInvite,
  subscribeAdminInvites,
  subscribeAdmins,
} from '../../services/adminService';
import type { AdminInvite, AdminUser } from '../../types';
import { formatDateTime } from '../../utils/dateUtils';

type AddMode = 'credentials' | 'invite' | 'uid';

export const AdminsPage: React.FC = () => {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [invites, setInvites] = useState<AdminInvite[]>([]);
  const [loading, setLoading] = useState(true);

  const [mode, setMode] = useState<AddMode>('credentials');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [uidInput, setUidInput] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<'admin' | 'super_admin'>('admin');
  const [submitting, setSubmitting] = useState(false);

  const [removeTarget, setRemoveTarget] = useState<{
    type: 'admin' | 'invite';
    id: string;
    label: string;
  } | null>(null);
  const [removing, setRemoving] = useState(false);

  useEffect(() => {
    const unsubAdmins = subscribeAdmins((list) => {
      setAdmins(list);
      setLoading(false);
    });
    const unsubInvites = subscribeAdminInvites(setInvites);
    return () => {
      unsubAdmins();
      unsubInvites();
    };
  }, []);

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!email.trim() || !displayName.trim()) {
      showToast('Email and display name are required.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'credentials') {
        if (password.length < 6) {
          showToast('Password must be at least 6 characters.', 'error');
          setSubmitting(false);
          return;
        }
        await addAdminWithCredentials({
          email,
          password,
          displayName,
          role,
          addedByUid: user.uid,
        });
        showToast(`Created admin account for ${email}.`, 'success');
      } else if (mode === 'invite') {
        await inviteAdminByEmail({
          email,
          displayName,
          role,
          addedByUid: user.uid,
        });
        showToast(
          `Invited ${email}. They will gain access on their next verified sign-in.`,
          'success'
        );
      } else {
        if (!uidInput.trim()) {
          showToast('Firebase Auth UID is required.', 'error');
          setSubmitting(false);
          return;
        }
        await addAdminByUid({
          uid: uidInput,
          email,
          displayName,
          role,
          addedByUid: user.uid,
        });
        showToast(`Added admin ${displayName}.`, 'success');
      }

      setEmail('');
      setPassword('');
      setUidInput('');
      setDisplayName('');
    } catch (err) {
      console.error(err);
      const msg = err instanceof Error ? err.message : 'Failed to add admin.';
      if (msg.includes('auth/operation-not-allowed')) {
        showToast(
          'Email/Password sign-in is disabled in Firebase Console. Use "Invite Google Email" or enable Email/Password under Authentication -> Sign-in method.',
          'error'
        );
      } else if (msg.includes('auth/email-already-in-use')) {
        showToast(
          'This email already exists in Firebase Auth. Use "Invite Google Email" or "Add by UID" instead.',
          'error'
        );
      } else {
        showToast(msg, 'error');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmRemove = async () => {
    if (!removeTarget) return;
    setRemoving(true);
    try {
      if (removeTarget.type === 'admin') {
        await removeAdmin(removeTarget.id);
        showToast(`Removed admin ${removeTarget.label}.`, 'success');
      } else {
        await removeAdminInvite(removeTarget.id);
        showToast(`Revoked invite for ${removeTarget.label}.`, 'success');
      }
      setRemoveTarget(null);
    } catch (err) {
      console.error(err);
      showToast('Failed to remove administrator.', 'error');
    } finally {
      setRemoving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-[#0F172A]">
          Administrator Access
        </h1>
        <p className="text-sm text-[#64748B] mt-0.5">
          Manage users authorized in the Firestore admins collection
        </p>
      </div>

      {/* Add Admin Card */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-[#0D9488]" />
            <h2 className="text-base font-semibold text-[#0F172A]">
              Add New Administrator
            </h2>
          </div>

          <div className="inline-flex p-1 rounded-lg bg-slate-100 border border-slate-200 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setMode('credentials')}
              className={`px-3 py-1.5 rounded-md transition-colors ${
                mode === 'credentials'
                  ? 'bg-white text-[#0F766E] shadow-xs'
                  : 'text-[#64748B]'
              }`}
            >
              Email + Password
            </button>
            <button
              type="button"
              onClick={() => setMode('invite')}
              className={`px-3 py-1.5 rounded-md transition-colors ${
                mode === 'invite'
                  ? 'bg-white text-[#0F766E] shadow-xs'
                  : 'text-[#64748B]'
              }`}
            >
              Invite Google Email
            </button>
            <button
              type="button"
              onClick={() => setMode('uid')}
              className={`px-3 py-1.5 rounded-md transition-colors ${
                mode === 'uid'
                  ? 'bg-white text-[#0F766E] shadow-xs'
                  : 'text-[#64748B]'
              }`}
            >
              Existing UID
            </button>
          </div>
        </div>

        <form
          onSubmit={handleAddAdmin}
          className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Display Name *
            </label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. Media Wing Convenor"
              className="w-full px-3.5 py-2 rounded-lg border border-slate-300"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Email Address *
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@darulhuda.org"
              className="w-full px-3.5 py-2 rounded-lg border border-slate-300"
            />
          </div>

          {mode === 'credentials' && (
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Initial Password (min 6 chars) *
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
          )}

          {mode === 'uid' && (
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Firebase Auth UID *
              </label>
              <input
                type="text"
                required
                value={uidInput}
                onChange={(e) => setUidInput(e.target.value)}
                placeholder="Firebase User UID"
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300 font-mono-num text-xs"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Role
            </label>
            <select
              value={role}
              onChange={(e) =>
                setRole(e.target.value as 'admin' | 'super_admin')
              }
              className="w-full px-3.5 py-2 rounded-lg border border-slate-300 bg-white"
            >
              <option value="admin">Admin</option>
              <option value="super_admin">Super Admin</option>
            </select>
          </div>

          <div className="sm:col-span-2 flex items-center justify-between gap-4 pt-1">
            <p className="text-xs text-slate-500">
              {mode === 'credentials' && (
                <span className="inline-flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-slate-400" />
                  <span>
                    Creates a Firebase Auth user and grants immediate admin
                    access.
                  </span>
                </span>
              )}
              {mode === 'invite' && (
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-slate-400" />
                  <span>
                    Automatically activates when the user signs in with Google.
                  </span>
                </span>
              )}
            </p>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-60 text-white text-sm font-semibold shrink-0"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <UserPlus className="w-4 h-4" />
              )}
              <span>Add Admin</span>
            </button>
          </div>
        </form>
      </div>

      {/* Active Admins Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-2">
          <Shield className="w-4 h-4 text-[#0D9488]" />
          <h2 className="text-base font-semibold text-[#0F172A]">
            Active Administrators ({admins.length})
          </h2>
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            <div className="h-10 bg-slate-100 rounded-lg animate-pulse" />
            <div className="h-10 bg-slate-100 rounded-lg animate-pulse" />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs font-semibold text-[#64748B] border-b border-slate-200">
                <tr>
                  <th className="px-6 py-3">Name</th>
                  <th className="px-6 py-3">Email</th>
                  <th className="px-6 py-3">Role</th>
                  <th className="px-6 py-3">UID</th>
                  <th className="px-6 py-3">Added</th>
                  <th className="px-6 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {admins.map((adm) => {
                  const isSelf = adm.uid === user?.uid;
                  return (
                    <tr key={adm.uid} className="hover:bg-slate-50/70">
                      <td className="px-6 py-3 font-medium text-[#0F172A]">
                        {adm.displayName}{' '}
                        {isSelf && (
                          <span className="text-xs text-[#0D9488] font-semibold">
                            (You)
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-3 text-slate-600">{adm.email}</td>
                      <td className="px-6 py-3 capitalize text-xs font-semibold text-slate-700">
                        {adm.role.replace('_', ' ')}
                      </td>
                      <td className="px-6 py-3 font-mono-num text-xs text-slate-500">
                        {adm.uid.slice(0, 12)}...
                      </td>
                      <td className="px-6 py-3 text-xs text-slate-500">
                        {formatDateTime(adm.createdAt)}
                      </td>
                      <td className="px-6 py-3 text-right">
                        <button
                          type="button"
                          disabled={isSelf && admins.length <= 1}
                          onClick={() =>
                            setRemoveTarget({
                              type: 'admin',
                              id: adm.uid,
                              label: adm.email,
                            })
                          }
                          title={
                            isSelf && admins.length <= 1
                              ? 'Cannot remove the last remaining admin'
                              : 'Remove admin'
                          }
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 disabled:opacity-30"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pending Invites */}
      {invites.length > 0 && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">
              Pending Email Invitations ({invites.length})
            </h2>
          </div>
          <div className="divide-y divide-slate-100">
            {invites.map((inv) => (
              <div
                key={inv.id}
                className="px-6 py-3.5 flex items-center justify-between gap-4 text-sm"
              >
                <div>
                  <div className="font-medium text-slate-900">
                    {inv.displayName} ({inv.email})
                  </div>
                  <div className="text-xs text-slate-500 capitalize">
                    Role: {inv.role.replace('_', ' ')} · Awaiting first verified
                    sign-in
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setRemoveTarget({
                      type: 'invite',
                      id: inv.id,
                      label: inv.email,
                    })
                  }
                  className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                  aria-label="Revoke invitation"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(removeTarget)}
        title={
          removeTarget?.type === 'admin'
            ? 'Remove Administrator'
            : 'Revoke Invitation'
        }
        description={`Remove admin access for ${removeTarget?.label}? They will immediately lose access to the admin panel.`}
        confirmLabel="Remove"
        loading={removing}
        onConfirm={handleConfirmRemove}
        onCancel={() => setRemoveTarget(null)}
      />
    </div>
  );
};

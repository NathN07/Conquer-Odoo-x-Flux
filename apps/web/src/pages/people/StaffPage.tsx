import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ShieldAlert, UserCheck, UserX, Users } from 'lucide-react';
import { Badge, Button, PageHeaderBand, SolidCard, StatePanel } from '../../components/ui/primitives';
import { useAuth } from '../../lib/auth-context';
import { useI18n } from '../../lib/i18n-context';
import { formatSupabaseError } from '../../lib/queries';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';

interface StaffRow {
  id: string;
  full_name: string;
  phone: string;
  email: string | null;
  role: string;
  requested_role: string | null;
  approval_status: 'pending' | 'approved' | 'rejected';
  is_active: boolean;
  created_at: string;
}

export function StaffPage() {
  const { staffProfile } = useAuth();
  const { lang } = useI18n();
  const qc = useQueryClient();
  const [roleDrafts, setRoleDrafts] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<string | null>(null);

  const staffQuery = useQuery({
    queryKey: ['staff-profiles-admin'],
    enabled: isSupabaseConfigured && staffProfile?.role === 'owner',
    queryFn: async () => {
      if (!supabase) return [];
      const { data, error } = await supabase
        .from('staff_profiles')
        .select('id, full_name, phone, email, role, requested_role, approval_status, is_active, created_at')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as StaffRow[];
    },
  });

  const approveMut = useMutation({
    mutationFn: async ({ id, role }: { id: string; role: string }) => {
      if (!supabase) throw new Error('Supabase not configured');
      const { error } = await supabase.rpc('approve_staff_request', {
        p_staff_id: id,
        p_assigned_role: role,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setFeedback(lang === 'hi' ? 'स्टाफ अनुरोध स्वीकृत किया गया।' : 'Staff request approved.');
      void qc.invalidateQueries({ queryKey: ['staff-profiles-admin'] });
    },
  });

  const rejectMut = useMutation({
    mutationFn: async (id: string) => {
      if (!supabase) throw new Error('Supabase not configured');
      const { error } = await supabase.rpc('reject_staff_request', { p_staff_id: id });
      if (error) throw error;
    },
    onSuccess: () => {
      setFeedback(lang === 'hi' ? 'अनुरोध अस्वीकृत किया गया।' : 'Request rejected.');
      void qc.invalidateQueries({ queryKey: ['staff-profiles-admin'] });
    },
  });

  const toggleActiveMut = useMutation({
    mutationFn: async ({ id, active }: { id: string; active: boolean }) => {
      if (!supabase) throw new Error('Supabase not configured');
      const { error } = await supabase.rpc('set_staff_active', {
        p_staff_id: id,
        p_is_active: active,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setFeedback(lang === 'hi' ? 'स्टाफ स्थिति अपडेट की गई।' : 'Staff status updated.');
      void qc.invalidateQueries({ queryKey: ['staff-profiles-admin'] });
    },
  });

  if (staffProfile?.role !== 'owner') {
    return (
      <StatePanel
        kind="error"
        title={lang === 'hi' ? 'केवल मालिक के लिए' : 'Owner Only'}
        message={lang === 'hi' ? 'यह पेज केवल मालिक देख सकते हैं।' : 'Only the owner can manage staff approvals.'}
      />
    );
  }

  if (staffQuery.isLoading) {
    return <StatePanel kind="loading" title={lang === 'hi' ? 'लोड हो रहा है...' : 'Loading staff...'} message="" />;
  }

  if (staffQuery.error) {
    return <StatePanel kind="error" title="Error" message={formatSupabaseError(staffQuery.error)} />;
  }

  const rows = staffQuery.data ?? [];
  const pending = rows.filter((r) => r.approval_status === 'pending');
  const others = rows.filter((r) => r.approval_status !== 'pending');

  return (
    <div className="space-y-6">
      <PageHeaderBand
        title={lang === 'hi' ? 'स्टाफ और अनुमतियाँ' : 'Staff & Approvals'}
        subtitle={
          lang === 'hi'
            ? 'नए स्टाफ अनुरोधों को स्वीकृत करें, भूमिका चुनें या खाता निष्क्रिय करें।'
            : 'Approve new access requests, assign roles, reject, or deactivate accounts.'
        }
        icon={<Users className="h-6 w-6" />}
      />

      {feedback ? (
        <SolidCard className="border-l-4 border-l-[#1B4D3E] py-3 text-sm font-semibold">
          {feedback}
        </SolidCard>
      ) : null}

      <SolidCard className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-extrabold flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-[#D97706]" />
            {lang === 'hi' ? 'लंबित अनुरोध' : 'Pending Access Requests'} ({pending.length})
          </h2>
        </div>

        {pending.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">
            {lang === 'hi' ? 'कोई लंबित अनुरोध नहीं है।' : 'No pending staff requests.'}
          </p>
        ) : (
          <div className="space-y-3">
            {pending.map((row) => {
              const selectedRole = roleDrafts[row.id] ?? row.requested_role ?? 'operator';
              return (
                <div
                  key={row.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] p-4"
                >
                  <div>
                    <div className="font-bold">{row.full_name}</div>
                    <div className="text-xs text-[var(--text-muted)]">
                      {row.phone} {row.email ? `· ${row.email}` : ''} ·{' '}
                      {lang === 'hi' ? 'अनुरोधित भूमिका:' : 'Requested:'} <b>{row.requested_role ?? row.role}</b>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={selectedRole}
                      onChange={(e) => setRoleDrafts((prev) => ({ ...prev, [row.id]: e.target.value }))}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-solid)] px-3 py-2 text-xs font-semibold"
                    >
                      <option value="manager">manager</option>
                      <option value="operator">operator</option>
                      <option value="mechanic">mechanic</option>
                    </select>
                    <Button
                      size="sm"
                      disabled={approveMut.isPending}
                      onClick={() => approveMut.mutate({ id: row.id, role: selectedRole })}
                    >
                      <UserCheck className="h-4 w-4" />
                      {lang === 'hi' ? 'स्वीकृत करें' : 'Approve'}
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={rejectMut.isPending}
                      onClick={() => rejectMut.mutate(row.id)}
                    >
                      <UserX className="h-4 w-4" />
                      {lang === 'hi' ? 'अस्वीकार करें' : 'Reject'}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </SolidCard>

      <SolidCard className="space-y-4">
        <h2 className="text-base font-extrabold flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-[#1B4D3E]" />
          {lang === 'hi' ? 'सभी स्टाफ सदस्य' : 'All Staff Accounts'} ({others.length})
        </h2>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-xs uppercase text-[var(--text-muted)]">
                <th className="py-2 pr-4">Name</th>
                <th className="py-2 pr-4">Phone</th>
                <th className="py-2 pr-4">Role</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {others.map((row) => (
                <tr key={row.id} className="border-b border-[var(--border-subtle)] last:border-b-0">
                  <td className="py-3 pr-4 font-semibold">{row.full_name}</td>
                  <td className="py-3 pr-4 text-xs text-[var(--text-muted)]">{row.phone}</td>
                  <td className="py-3 pr-4">
                    <Badge tone="slate">{row.role}</Badge>
                  </td>
                  <td className="py-3 pr-4">
                    <Badge tone={row.is_active && row.approval_status === 'approved' ? 'mint' : 'amber'}>
                      {row.approval_status === 'rejected'
                        ? 'rejected'
                        : row.is_active
                          ? 'active'
                          : 'inactive'}
                    </Badge>
                  </td>
                  <td className="py-3 text-right">
                    {row.role !== 'owner' ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={toggleActiveMut.isPending}
                        onClick={() => toggleActiveMut.mutate({ id: row.id, active: !row.is_active })}
                      >
                        {row.is_active
                          ? lang === 'hi'
                            ? 'निष्क्रिय करें'
                            : 'Deactivate'
                          : lang === 'hi'
                            ? 'सक्रिय करें'
                            : 'Activate'}
                      </Button>
                    ) : (
                      <span className="text-xs text-[var(--text-muted)]">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SolidCard>
    </div>
  );
}

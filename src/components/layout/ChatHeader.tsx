import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  PanelLeft,
  PlusCircle,
  Bell,
  Settings,
  LogOut,
  Building2,
  ChevronDown,
} from 'lucide-react';
import { useAuth } from '@/src/services/auth/AuthContext';
import { documindApi } from '@/src/services/api/documindApi';
import { PassageIQLogo } from '@/src/components/shared/PassageIQLogo';
import { formatRelativeTime } from '@/src/utils/format';
import { cn } from '@/src/utils/cn';

export function ChatHeader({
  onOpenDrawer,
  onNewChat,
  transparent = false,
}: {
  onOpenDrawer: () => void;
  onNewChat: () => void;
  transparent?: boolean;
}) {
  const navigate = useNavigate();
  const { user, workspaces, activeWorkspace, setActiveWorkspaceId, logout } = useAuth();
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const { data: recentLogs = [] } = useQuery({
    queryKey: ['audit-logs', activeWorkspace?.id],
    queryFn: () => documindApi.getAuditLogs(),
    enabled: notificationsOpen && Boolean(activeWorkspace?.id),
  });

  const handleLogout = async () => {
    setProfileOpen(false);
    await logout();
    navigate('/auth/login');
  };

  return (
    <header
      className={cn(
        'h-16 px-3 sm:px-6 flex items-center justify-between gap-3 shrink-0 transition-colors z-30',
        transparent
          ? 'fixed top-0 left-0 right-0 bg-white/35 backdrop-blur-md border-b border-transparent'
          : 'sticky top-0 bg-white/90 backdrop-blur-md border-b border-[#E6E1F8]'
      )}
    >
      {/* Left zone: Drawer toggle, PassageIQ brand, divider, New chat pill */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenDrawer}
          aria-label="Open workspace navigation"
          title="Open navigation"
          className="h-9 w-9 rounded-full flex items-center justify-center text-[#4A4A68] hover:text-[#171735] hover:bg-[#F1EDFF]/80 transition-colors cursor-pointer shrink-0"
        >
          <PanelLeft className="h-[18px] w-[18px]" />
        </button>

        <button
          type="button"
          onClick={() => navigate('/')}
          className="flex items-center px-1 py-1 rounded-xl hover:bg-[#F1EDFF]/60 transition-colors cursor-pointer shrink-0"
        >
          <PassageIQLogo markSize={28} textClassName="text-[18px]" />
        </button>

        <span className="hidden sm:block h-5 w-px bg-[#DFD7FA] mx-0.5 shrink-0" aria-hidden="true" />

        <button
          type="button"
          onClick={onNewChat}
          className="inline-flex items-center gap-2 h-9 px-3 sm:px-4 rounded-full bg-white/80 hover:bg-white border border-[#E0D8FA] hover:border-[#C7BAFA] text-[#171735] text-[13px] font-medium shadow-[0_2px_10px_rgba(101,56,232,0.06)] transition-all cursor-pointer shrink-0"
        >
          <PlusCircle className="h-4 w-4 text-[#6538E8] shrink-0" />
          <span className="hidden sm:inline whitespace-nowrap">New chat</span>
        </button>
      </div>

      {/* Right zone: Workspace pill selector, Notifications, Settings, Profile */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {workspaces.length > 0 && (
          <div className="hidden md:flex items-center relative h-9 rounded-full bg-white/80 hover:bg-white border border-[#E0D8FA] shadow-[0_2px_10px_rgba(101,56,232,0.05)] transition-all">
            <Building2 className="h-3.5 w-3.5 text-[#171735] absolute left-3.5 pointer-events-none" />
            <select
              aria-label="Current workspace"
              value={activeWorkspace?.id ?? ''}
              onChange={(e) => setActiveWorkspaceId(e.target.value)}
              className="appearance-none bg-transparent h-full pl-9 pr-8 text-[13px] font-medium text-[#171735] focus:outline-none cursor-pointer max-w-[190px] truncate"
            >
              {workspaces.map((ws) => (
                <option key={ws.id} value={ws.id}>
                  {ws.name}
                </option>
              ))}
            </select>
            <ChevronDown className="h-3.5 w-3.5 text-[#74748C] absolute right-3 pointer-events-none" />
          </div>
        )}

        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setNotificationsOpen((prev) => !prev);
              setProfileOpen(false);
            }}
            aria-label="Notifications"
            className="h-9 w-9 rounded-full flex items-center justify-center bg-white/75 hover:bg-white border border-transparent hover:border-[#E0D8FA] text-[#171735] transition-all cursor-pointer"
          >
            <Bell className="h-[18px] w-[18px]" />
          </button>

          {notificationsOpen && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setNotificationsOpen(false)}
              />
              <div className="absolute right-0 mt-2 w-72 rounded-2xl border border-[#E6E1F8] bg-white shadow-[0_14px_40px_rgba(23,23,53,0.12)] p-3 z-40">
                <div className="flex items-center justify-between pb-2 border-b border-[#F1EDFF]">
                  <span className="text-xs font-semibold text-[#171735]">Recent activity</span>
                  <button
                    type="button"
                    onClick={() => setNotificationsOpen(false)}
                    className="text-[11px] text-[#74748C] hover:text-[#171735] cursor-pointer"
                  >
                    Close
                  </button>
                </div>
                <div className="divide-y divide-[#F1EDFF] mt-1 text-xs max-h-64 overflow-y-auto">
                  {recentLogs.length === 0 ? (
                    <p className="py-4 text-center text-[#74748C]">No workspace activity yet.</p>
                  ) : (
                    recentLogs.slice(0, 6).map((log) => (
                      <div key={log.id} className="py-2.5">
                        <p className="font-medium text-[#171735] truncate">{log.target}</p>
                        <p className="text-[#74748C] mt-0.5">
                          {log.action.replace('.', ' · ')} · {formatRelativeTime(log.timestamp)}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => navigate('/settings')}
          aria-label="Settings"
          title="Settings"
          className="h-9 w-9 rounded-full flex items-center justify-center bg-white/75 hover:bg-white border border-transparent hover:border-[#E0D8FA] text-[#171735] transition-all cursor-pointer"
        >
          <Settings className="h-[18px] w-[18px]" />
        </button>

        <div className="relative ml-0.5">
          <button
            type="button"
            onClick={() => {
              setProfileOpen((prev) => !prev);
              setNotificationsOpen(false);
            }}
            aria-label="User profile menu"
            className="h-9 w-9 rounded-full overflow-hidden ring-2 ring-white shadow-[0_4px_14px_rgba(101,56,232,0.25)] hover:ring-[#D4CAF6] transition-all cursor-pointer shrink-0"
          >
            {user?.avatar_url ? (
              <img
                src={user.avatar_url}
                alt={user.name}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="h-full w-full bg-gradient-to-br from-[#6538E8] to-[#4938C8] text-white text-xs font-semibold flex items-center justify-center">
                {user?.name?.slice(0, 1).toUpperCase() || 'P'}
              </div>
            )}
          </button>

          {profileOpen && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setProfileOpen(false)}
              />
              <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-[#E6E1F8] bg-white shadow-[0_14px_40px_rgba(23,23,53,0.12)] p-1.5 z-40">
                <div className="px-3 py-2 border-b border-[#F1EDFF] mb-1">
                  <p className="text-xs font-semibold text-[#171735] truncate">{user?.name}</p>
                  <p className="text-[11px] text-[#74748C] truncate">{user?.email}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    navigate('/settings');
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs text-[#171735] rounded-xl hover:bg-[#F1EDFF]/70 cursor-pointer"
                >
                  <Settings className="h-3.5 w-3.5 text-[#6538E8]" />
                  Account & settings
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs text-rose-700 rounded-xl hover:bg-rose-50 cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign out
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

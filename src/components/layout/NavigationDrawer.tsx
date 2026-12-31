import React, { useEffect } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  X,
  MessageSquareText,
  SquarePen,
  LayoutDashboard,
  FileText,
  FolderKanban,
  GitCompareArrows,
  FileSpreadsheet,
  BarChart3,
  Cpu,
  Settings,
  LogOut,
} from 'lucide-react';
import { PassageIQLogo } from '@/src/components/shared/PassageIQLogo';
import type { Conversation } from '@/src/types/api';
import { useAuth } from '@/src/services/auth/AuthContext';
import { cn } from '@/src/utils/cn';
import { formatRelativeTime } from '@/src/utils/format';

const WORKSPACE_NAV_ITEMS = [
  { to: '/overview', label: 'Overview', icon: LayoutDashboard },
  { to: '/documents', label: 'Documents', icon: FileText },
  { to: '/collections', label: 'Collections', icon: FolderKanban },
  { to: '/comparison', label: 'Document Comparison', icon: GitCompareArrows },
  { to: '/summaries', label: 'AI Summaries', icon: FileSpreadsheet },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/jobs', label: 'Processing Jobs', icon: Cpu },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function NavigationDrawer({
  open,
  onClose,
  onNewChat,
  conversations = [],
  onSelectConversation,
  activeConversationId,
}: {
  open: boolean;
  onClose: () => void;
  onNewChat: () => void;
  conversations?: Conversation[];
  onSelectConversation?: (conversationId: string) => void;
  activeConversationId?: string | null;
}) {
  const navigate = useNavigate();
  const { user, logout, activeWorkspace } = useAuth();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const handleSignOut = async () => {
    onClose();
    await logout();
    navigate('/auth/login');
  };

  return (
    <div
      className={cn(
        'fixed inset-0 z-50 transition-opacity duration-200',
        open ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
      )}
      aria-hidden={!open}
    >
      <div
        className="fixed inset-0 bg-slate-900/30 backdrop-blur-[1px]"
        onClick={onClose}
      />

      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Workspace navigation"
        className={cn(
          'relative z-10 h-full w-[280px] max-w-[85vw] bg-white border-r border-slate-200 shadow-xl flex flex-col transition-transform duration-200 ease-out',
          open ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        {/* Drawer header */}
        <div className="h-14 px-4 flex items-center justify-between border-b border-[#F1EDFF] shrink-0">
          <PassageIQLogo markSize={24} textClassName="text-[16px]" />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation drawer"
            className="h-7 w-7 rounded-md flex items-center justify-center text-slate-400 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Primary chat actions */}
        <div className="p-3 space-y-1 border-b border-slate-100 shrink-0">
          <button
            type="button"
            onClick={() => {
              onNewChat();
              onClose();
            }}
            className="w-full h-9 px-3 rounded-full bg-gradient-to-r from-[#6538E8] to-[#4938C8] text-white text-xs font-medium flex items-center gap-2 hover:brightness-110 transition-all cursor-pointer shadow-[0_4px_12px_rgba(101,56,232,0.25)]"
          >
            <SquarePen className="h-3.5 w-3.5" />
            New Chat
          </button>

          <NavLink
            to="/"
            end
            onClick={onClose}
            className={({ isActive }) =>
              cn(
                'w-full h-9 px-3 rounded-lg text-xs font-medium flex items-center gap-2.5 transition-colors',
                isActive
                  ? 'bg-[#F1EDFF] text-[#6538E8]'
                  : 'text-[#4A4A68] hover:bg-[#FAF9FF]'
              )
            }
          >
            <MessageSquareText className="h-4 w-4 shrink-0" />
            <span>AI Chat Home</span>
          </NavLink>
        </div>

        {/* Scrollable body: Workspace pages + Recent conversations */}
        <div className="flex-1 overflow-y-auto px-3 py-3 space-y-5">
          <div>
            <p className="px-2.5 pb-1.5 text-[11px] font-medium text-slate-400">
              Workspace
            </p>
            <nav className="space-y-0.5" aria-label="Workspace modules">
              {WORKSPACE_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={onClose}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center gap-2.5 h-9 px-2.5 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap',
                        isActive
                          ? 'bg-[#F1EDFF] text-[#6538E8]'
                          : 'text-[#4A4A68] hover:bg-[#FAF9FF] hover:text-[#171735]'
                      )
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>
          </div>

          {conversations.length > 0 && (
            <div>
              <p className="px-2.5 pb-1.5 text-[11px] font-medium text-slate-400">
                Recent chats
              </p>
              <div className="space-y-0.5">
                {conversations.slice(0, 8).map((conv) => (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => {
                      if (onSelectConversation) {
                        onSelectConversation(conv.id);
                      } else {
                        navigate(`/?conversation=${encodeURIComponent(conv.id)}`);
                      }
                      onClose();
                    }}
                    className={cn(
                      'w-full text-left px-2.5 py-2 rounded-lg transition-colors cursor-pointer',
                      activeConversationId === conv.id
                        ? 'bg-slate-100 text-slate-900'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    )}
                  >
                    <p className="text-xs font-medium truncate">{conv.title}</p>
                    <p className="text-[11px] text-slate-400 truncate mt-0.5">
                      {formatRelativeTime(conv.updated_at)}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer profile */}
        <div className="p-3 border-t border-slate-100 shrink-0">
          <div className="flex items-center gap-2.5">
            {user?.avatar_url ? (
              <img
                src={user.avatar_url}
                alt={user.name}
                referrerPolicy="no-referrer"
                className="h-8 w-8 rounded-full object-cover border border-slate-200 shrink-0"
              />
            ) : (
              <div className="h-8 w-8 rounded-full bg-[#F1EDFF] text-[#6538E8] text-xs font-semibold flex items-center justify-center shrink-0">
                {user?.name?.slice(0, 2).toUpperCase() || 'PI'}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-slate-900 truncate">{user?.name}</p>
              <p className="text-[11px] text-slate-500 truncate">{activeWorkspace?.name ?? 'Workspace'}</p>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              title="Sign out"
              aria-label="Sign out"
              className="p-1.5 rounded-md text-slate-400 hover:text-rose-700 hover:bg-rose-50 cursor-pointer shrink-0"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}

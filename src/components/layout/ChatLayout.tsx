import React, { useEffect, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { documindApi, setActiveWorkspaceForApi } from '@/src/services/api/documindApi';
import { useAuth } from '@/src/services/auth/AuthContext';
import { ChatHeader } from './ChatHeader';
import { NavigationDrawer } from './NavigationDrawer';
import { UploadDialog } from '@/src/components/shared/UploadDialog';

export interface ChatLayoutContext {
  openUploadDialog: () => void;
  openDrawer: () => void;
  newChatSignal: number;
}

export function ChatLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { activeWorkspace } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [newChatSignal, setNewChatSignal] = useState(0);

  const isChatHome = location.pathname === '/';

  useEffect(() => {
    setActiveWorkspaceForApi(activeWorkspace?.id ?? '');
  }, [activeWorkspace?.id]);

  const { data: collections = [] } = useQuery({
    queryKey: ['collections', activeWorkspace?.id],
    queryFn: () => documindApi.getCollections(),
    enabled: Boolean(activeWorkspace?.id),
  });

  const { data: conversations = [] } = useQuery({
    queryKey: ['conversations', activeWorkspace?.id],
    queryFn: () => documindApi.getConversations(),
    enabled: Boolean(activeWorkspace?.id),
  });

  const handleNewChat = () => {
    setNewChatSignal((prev) => prev + 1);
    navigate('/');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9FF] text-[#171735]">
      <ChatHeader
        onOpenDrawer={() => setDrawerOpen(true)}
        onNewChat={handleNewChat}
        transparent={isChatHome}
      />

      <main className="flex-1 min-w-0 flex flex-col">
        <Outlet
          context={
            {
              openUploadDialog: () => setUploadOpen(true),
              openDrawer: () => setDrawerOpen(true),
              newChatSignal,
            } satisfies ChatLayoutContext
          }
        />
      </main>

      <NavigationDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        onNewChat={handleNewChat}
        conversations={conversations}
      />

      <UploadDialog
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        collections={collections}
      />
    </div>
  );
}

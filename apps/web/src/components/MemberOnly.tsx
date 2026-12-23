'use client';

import { useSyncExternalStore, type ReactNode } from 'react';
import { useAuthStore } from '@prometheus-fe/stores';
import RedButton from '@/src/components/RedButton';

const subscribe = (notify: () => void) => {
  const stopHydrating = useAuthStore.persist.onHydrate(notify);
  const stopHydrated = useAuthStore.persist.onFinishHydration(notify);
  return () => { stopHydrating(); stopHydrated(); };
};

export const useAuthHydrated = () => useSyncExternalStore(
  subscribe,
  () => useAuthStore.persist.hasHydrated(),
  () => false,
);

export default function MemberOnly({ children }: { children: ReactNode }) {
  const hydrated = useAuthHydrated();
  const user = useAuthStore((state) => state.user);
  const accessToken = useAuthStore((state) => state.accessToken);

  if (!hydrated) return <div className="p-8 text-center text-white">로그인 상태 확인 중...</div>;
  if (!user || !accessToken) {
    return (
      <div className="p-8 text-center text-white">
        <p className="mb-4">로그인이 필요한 서비스입니다.</p>
        <RedButton href="/auth/login">로그인하기</RedButton>
      </div>
    );
  }
  return children;
}

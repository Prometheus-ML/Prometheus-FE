'use client';

import { Suspense, useEffect, useState, type ReactNode } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { useApi } from '@prometheus-fe/context';
import { useAuthStore } from '@prometheus-fe/stores';
import { useAuthHydrated } from '@/src/components/MemberOnly';
import { ReviewProfileContext, type ReviewProfile } from '@/src/context/ReviewProfile';
import { ProjectReview, type ReviewedProject } from '@/src/components/project/ProjectReview';
import ReadOnlyControls from './ReadOnlyControls';

const message = 'min-h-screen grid place-content-center text-white text-center gap-5 font-pretendard';

export default function Directory({ children }: { children: ReactNode }) {
  const path = usePathname();
  const hydrated = useAuthHydrated();
  const token = useAuthStore(state => state.accessToken);
  const { member } = useApi();
  const [verified, setVerified] = useState<string | null>(null);
  const [profile, setProfile] = useState<ReviewProfile | null>(null);
  const [error, setError] = useState('');
  const login = path.startsWith('/auth/');

  useEffect(() => {
    function changed(e: StorageEvent) {
      if (!e.key || e.key === 'auth-store') void useAuthStore.persist.rehydrate();
    }
    function restored(e: PageTransitionEvent) {
      if (e.persisted) window.location.reload();
    }
    window.addEventListener('storage', changed);
    window.addEventListener('pageshow', restored);
    return () => {
      window.removeEventListener('storage', changed);
      window.removeEventListener('pageshow', restored);
    };
  }, []);

  useEffect(() => {
    setError('');
    setVerified(null);
    setProfile(null);
    if (!token || !hydrated || login) return;
    let active = true;
    member.me().then(data => {
      if (!active || token !== useAuthStore.getState().accessToken) return;
      const { id, name, email, grant, gen, status } = data;
      // Use the authenticated snapshot identity, never the test member ID.
      useAuthStore.getState().setUser({ id, name, email, grant, gen, status });
      setProfile(data);
      setVerified(token);
    }).catch(err => {
      if (active) setError(err.status === 403
        ? '스테이징과 운영 백업 양쪽에 등록된 관리자 계정이 필요합니다.'
        : '운영 백업을 불러오지 못했습니다. 새로고침 후 다시 시도해 주세요.');
    });
    return () => { active = false; };
  }, [hydrated, login, token, member]);

  if (login) return children;
  if (!hydrated || (token && token !== verified && !error)) {
    return <div className={message}>운영 백업 조회 권한을 확인하고 있습니다.</div>;
  }
  if (!token || !profile || error) return (
    <div className={message}>
      <p>{error || '운영 백업은 관리자 로그인 후 확인할 수 있습니다.'}</p>
      <a href="/auth/login" className="underline" onClick={() => sessionStorage.setItem('review-return', path + window.location.search)}>관리자 로그인</a>
    </div>
  );
  return (
    <ReviewProfileContext.Provider value={profile}>
      <ReadOnlyControls />
      <span className="fixed bottom-2 left-2 z-40 pointer-events-none rounded bg-black/80 px-2 py-1 text-xs text-[#ffa282]">
        운영 백업 / 읽기 전용 <span className="hidden sm:inline">2026.12.22 21:30 KST</span>
      </span>
      {path === '/project' || path === '/project-detail'
        ? <Suspense><Projects>{children}</Projects></Suspense>
        : children}
    </ReviewProfileContext.Provider>
  );
}

// Keep the existing project panel, team view and back-to-list state.
function Projects({ children }: { children: ReactNode }) {
  const { project } = useApi();
  const path = usePathname();
  const params = useSearchParams();
  const id = path === '/project-detail' ? Number(params.get('id')) : null;
  const [items, setItems] = useState<ReviewedProject[]>();
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    setItems(undefined);
    setError(false);
    async function read(): Promise<ReviewedProject[]> {
      if (id === null) {
        const { projects } = await project.list({ page: 1, size: 100 });
        return projects.map(item => ({ ...item, team: [] }));
      }
      if (!Number.isSafeInteger(id) || id < 1) return [];
      const [item, team] = await Promise.all([project.get(id), project.listMembers(id, { size: 100 })]);
      return [{ ...item, team: team.members.map(person => ({ ...person, id: Number(person.id) })) }];
    }
    read().then(data => { if (active) setItems(data); }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [id, project]);
  if (error) return <p className={message}>프로젝트를 불러오지 못했습니다. <a href="/project">목록 보기</a></p>;
  if (!items) return <p className={message}>프로젝트를 불러오고 있습니다.</p>;
  return <ProjectReview.Provider value={items}>{children}</ProjectReview.Provider>;
}

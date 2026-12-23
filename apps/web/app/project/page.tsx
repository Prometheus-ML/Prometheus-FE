'use client';

import { useState, useEffect, useMemo, useCallback, useContext } from 'react';
import { ProjectReview, reviewProjectUrl } from '@/src/components/project/ProjectReview';
import Link from 'next/link';
import { useApi } from '@prometheus-fe/context';
import { useImage } from '@prometheus-fe/hooks';
import { useAuthStore } from '@prometheus-fe/stores';
import { Project } from '@prometheus-fe/types';
import GlassCard from '@/src/components/GlassCard';
import RedButton from '@/src/components/RedButton';
import QueryBar from '@/src/components/QueryBar';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { 
  faFolder, 
  faEye, 
  faCalendarAlt, 
  faTags, 
  faUsers, 
  faArrowLeft, 
  faCircle
} from '@fortawesome/free-solid-svg-icons';
import Image from 'next/image';

const previousGenLimit = 4;

export default function ProjectPage() {
  const review = useContext(ProjectReview);
  const user = useAuthStore((state) => state.user);
  const accessToken = useAuthStore((state) => state.accessToken);
  const isAuthenticated = Boolean(user && accessToken);
  const { project } = useApi();

  const { getThumbnailUrl, getDefaultImageUrl } = useImage();

  // 상태 관리
  const [saved] = useState<{ page: number; search: string; gen: string; top: number } | undefined>(
    () => review ? window.history.state?.projectList : undefined,
  );
  const [result, setResult] = useState<{ projects: Project[]; total: number }>({ projects: [], total: 0 });
  const [page, setPage] = useState<number>(saved?.page ?? 1);
  const [size] = useState<number>(15);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [imageErrors, setImageErrors] = useState<Record<string, boolean>>({});

  // 검색 상태
  const [searchTerm, setSearchTerm] = useState<string>(saved?.search ?? '');
  const [selectedGen, setSelectedGen] = useState<string>(saved?.gen ?? 'all');
  const [filters, setFilters] = useState({ search: saved?.search ?? '', gen: saved?.gen ?? 'all' });
  const { search: appliedSearchTerm, gen: appliedGen } = filters;

  const rememberList = () => {
    const projectList = { page, search: appliedSearchTerm, gen: appliedGen, top: window.scrollY };
    window.history.replaceState({ ...window.history.state, projectList }, '');
  };

  useEffect(() => {
    if (!saved) return;
    window.scrollTo(0, saved.top);
    window.history.replaceState({ ...window.history.state, projectList: undefined }, '');
  }, [saved]);

  const matches = useMemo(() => {
    if (!review) return null;
    const fold = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const term = fold(appliedSearchTerm.trim());
    return review.filter(project => {
      if (appliedGen === 'previous' ? project.gen > previousGenLimit : appliedGen !== 'all' && String(project.gen) !== appliedGen) return false;
      return !term || [project.title, ...(project.keywords || [])].some(s => fold(s).includes(term));
    });
  }, [review, appliedGen, appliedSearchTerm]);
  const total = matches?.length ?? result.total;
  const totalPages = useMemo(() => Math.max(1, Math.ceil(total / size)), [total, size]);
  const filteredProjects = matches ? matches.slice((page - 1) * size, page * size) : result.projects;

  // 검색 조건과 페이지를 함께 적용한 뒤 마지막 요청의 목록과 개수만 반영한다.
  useEffect(() => {
    if (review) return;
    let active = true;
    setIsLoading(true);
    const generation = filters.gen === 'previous' ? { max_gen: previousGenLimit } : { gen: Number(filters.gen) };
    project.list({
      page, size,
      ...(filters.search && { search: filters.search }),
      ...(filters.gen !== 'all' && generation),
    }).then(response => {
      if (!active) return;
      setResult(response);
      setImageErrors({});
    }).catch(err => {
      if (!active) return;
      console.error('Failed to fetch projects:', err);
      setResult({ projects: [], total: 0 });
    }).finally(() => {
      if (active) setIsLoading(false);
    });
    return () => { active = false; };
  }, [review, page, size, filters, project]);

  // 검색 핸들러
  const handleSearch = useCallback(() => {
    setFilters({ search: searchTerm.trim(), gen: selectedGen });
    setPage(1);
  }, [searchTerm, selectedGen]);

  // 초기화 핸들러
  const handleReset = useCallback(() => {
    setSearchTerm('');
    setSelectedGen('all');
    setFilters({ search: '', gen: 'all' });
    setPage(1);
  }, []);

  // 페이지 이동
  const prevPage = useCallback(() => {
    if (page > 1) {
      setPage(page - 1);
      if (review) window.scrollTo(0, 0);
    }
  }, [page, review]);

  const nextPage = useCallback(() => {
    if (page < totalPages) {
      setPage(page + 1);
      if (review) window.scrollTo(0, 0);
    }
  }, [page, totalPages, review]);

  // 기수별 색상 반환 (멤버 페이지와 동일한 스타일)
  const getGenColor = (gen: number) => {
    if (gen <= previousGenLimit) return 'bg-gray-500/20 text-gray-300';
    return 'bg-[#8B0000] text-[#ffa282]';
  };

  // 이미지 에러 처리
  const handleImageError = (projectId: string) => {
    setImageErrors(prev => ({ ...prev, [projectId]: true }));
  };



  // 현재 기수 계산 (2022년 3월부터 6개월 단위)
  const getCurrentGen = useCallback(() => {
    const startDate = new Date('2022-03-01');
    const now = new Date();
    const monthsDiff = (now.getFullYear() - startDate.getFullYear()) * 12 + (now.getMonth() - startDate.getMonth());
    return Math.floor(monthsDiff / 6) + 1;
  }, []);

  // 기수 옵션 생성 (날짜 기반, 최신 기수부터 역순, 이전기수 맨 뒤)
  const genOptions = [
    { value: 'all', label: '전체 기수' },
    ...Array.from({ length: getCurrentGen() }, (_, i) => {
      const gen = getCurrentGen() - i; // 최신 기수부터 역순으로
      if (gen > previousGenLimit) {
        return {
          value: gen.toString(),
          label: `${gen}기`
        };
      }
      return null;
    }).filter((option): option is { value: string; label: string } => option !== null),
    { value: 'previous', label: '이전기수' }
  ];

  // Skeleton UI Component
  const SkeletonCard = () => (
    <div className="p-4 animate-pulse">
      <div className="w-full aspect-video bg-gray-600 rounded-lg mb-4"></div>
      <div className="space-y-3">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2 flex-1 mr-2">
            <div className="w-32 h-6 bg-gray-600 rounded"></div>
            <div className="w-16 h-5 bg-gray-600 rounded"></div>
          </div>
        </div>
        <div className="h-10">
          <div className="w-full h-4 bg-gray-600 rounded mb-2"></div>
          <div className="w-3/4 h-4 bg-gray-600 rounded"></div>
        </div>
        <div className="flex items-center justify-between">
          <div className="flex gap-1">
            <div className="w-12 h-6 bg-gray-600 rounded-full"></div>
            <div className="w-16 h-6 bg-gray-600 rounded-full"></div>
            <div className="w-14 h-6 bg-gray-600 rounded-full"></div>
          </div>
          <div className="w-12 h-6 bg-gray-600 rounded"></div>
        </div>
      </div>
    </div>
  );

  // Loading state with skeleton
  if (isLoading && !appliedSearchTerm && appliedGen === 'all') {
    return (
      <div className="md:max-w-6xl max-w-xl mx-auto min-h-screen font-pretendard">
        {/* 헤더 */}
        <header className="mx-4 px-6 py-6 border-b border-white/20">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <button 
                onClick={() => window.history.back()}
                className="w-10 h-10 flex items-center justify-center text-[#FFFFFF] hover:text-[#e0e0e0] transition-colors"
              >
                <FontAwesomeIcon icon={faArrowLeft} className="w-5 h-5" />
              </button>
              <div>
                <h1 className="text-xl font-kimm-bold text-[#FFFFFF]">프로젝트</h1>
                <p className="text-sm font-pretendard text-[#e0e0e0]">프로메테우스 프로젝트 목록</p>
              </div>
            </div>
          </div>
        </header>

        <div className="px-4 py-6">
          {/* 검색 및 필터 - 로그인 상태에서만 표시 */}
          {isAuthenticated && (
            <div className="mb-6 space-y-4">
              <QueryBar
                searchTerm={searchTerm}
                onSearchTermChange={setSearchTerm}
                selects={[
                  {
                    id: 'gen',
                    value: selectedGen,
                    onChange: setSelectedGen,
                    options: genOptions
                  }
                ]}
                onSearch={handleSearch}
                onReset={handleReset}
                placeholder="프로젝트명, 키워드를 검색해보세요!"
              />
            </div>
          )}

          {/* Project Cards Skeleton */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 6 }).map((_, index) => (
              <GlassCard key={index} className="overflow-hidden">
                <SkeletonCard />
              </GlassCard>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="md:max-w-6xl max-w-xl mx-auto min-h-screen font-pretendard">
      {/* 헤더 */}
      <header className="mx-4 px-4 sm:px-6 py-2 sm:py-4 border-b border-white/20">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button 
              onClick={() => window.history.back()}
              className="w-6 h-6 md:w-10 md:h-10 flex items-center justify-center text-[#FFFFFF] hover:text-[#e0e0e0] transition-colors"
            >
              <FontAwesomeIcon icon={faArrowLeft} className="w-4 h-4 md:w-5 md:h-5" />
            </button>
            <div>
              <h1 className="text-xl font-kimm-bold text-[#FFFFFF]">프로젝트</h1>
              <p className="text-sm font-pretendard text-[#e0e0e0]">프로메테우스 프로젝트 목록</p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-sm text-[#e0e0e0]">전체 <span className="text-[#ffa282] font-bold">{total}</span>개</p>
          </div>
        </div>
      </header>

      <div className="px-4 py-6">
        {/* 검색 및 필터 - 로그인 상태에서만 표시 */}
        {isAuthenticated && (
          <div className="mb-6 space-y-4">
            <QueryBar
              searchTerm={searchTerm}
              onSearchTermChange={setSearchTerm}
              selects={[
                {
                  id: 'gen',
                  value: selectedGen,
                  onChange: setSelectedGen,
                  options: genOptions
                }
              ]}
              onSearch={handleSearch}
              onReset={handleReset}
              placeholder="프로젝트명, 키워드를 검색해보세요!"
            />
          </div>
        )}

        {/* 검색 결과 수 */}
        {!isLoading && (appliedSearchTerm || appliedGen !== 'all') && (
          <div className="mb-4 text-sm text-[#e0e0e0]">
            검색 결과: {total}개
          </div>
        )}

        {/* 프로젝트 목록 */}
        {isLoading && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 6 }).map((_, index) => (
              <GlassCard key={index} className="overflow-hidden">
                <SkeletonCard />
              </GlassCard>
            ))}
          </div>
        )}
        
        {!isLoading && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredProjects.map((project: Project) => (
              <GlassCard 
                key={project.id} 
                className="overflow-hidden hover:bg-white/20 transition-colors border border-white/20 cursor-pointer group"
                href={review ? reviewProjectUrl(project.id) : undefined}
                onClick={review ? rememberList : () => { window.location.href = `/project-detail?id=${project.id}`; }}
              >
                <div className="p-4">
                  {/* 프로젝트 이미지 */}
                  <div className="mb-4">
                    <div className="w-full aspect-video rounded-lg overflow-hidden bg-white/10">
                      {project.thumbnail_url && !imageErrors[project.id.toString()] ? (
                        <Image
                          src={review ? project.thumbnail_url : getThumbnailUrl(project.thumbnail_url, 400)}
                          crossOrigin={review ? 'anonymous' : undefined}
                          referrerPolicy={review ? 'no-referrer' : undefined}
                          alt={project.title}
                          width={400}
                          height={225}
                          className="w-full h-full object-cover"
                          onError={() => handleImageError(project.id.toString())}
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-white/10">
                          <FontAwesomeIcon icon={faFolder} className="text-white/50 text-4xl" />
                        </div>
                      )}
                    </div>
                  </div>

                  {/* 프로젝트 정보 */}
                  <div className="space-y-3">
                    {/* 제목과 기수 */}
                                      <div className="flex items-start justify-between">
                      <div className="flex items-center gap-2 flex-1 mr-2">
                        <h3 className="text-lg font-semibold text-white line-clamp-2">
                          {project.title}
                    </h3>
                        <span className={`px-1.5 py-0.5 text-xs rounded-full font-medium flex font-semibold items-center gap-1 flex-shrink-0 ${getGenColor(project.gen)}`}>
                          {project.gen <= previousGenLimit ? '이전기수' : `${project.gen}기`}
                        </span>
                      </div>
                  </div>

                    {/* 설명 (두 줄 고정) */}
                    {project.description && (
                      <div className="h-10">
                        <p className="text-gray-300 text-sm line-clamp-2">
                        {project.description}
                      </p>
                      </div>
                    )}

                    {/* 키워드 */}
                    <div className="flex items-center justify-between">
                      <div className="flex flex-wrap gap-1 flex-1">
                        {project.keywords && project.keywords.length > 0 ? (
                          project.keywords.slice(0, 3).map((keyword, index) => (
                          <span
                            key={index}
                            className="px-2 py-1 text-xs bg-white/20 text-white rounded-full"
                          >
                              #{keyword}
                          </span>
                          ))
                        ) : (
                          <span className="text-xs text-gray-500">키워드 없음</span>
                        )}
                        {project.keywords && project.keywords.length > 3 && (
                          <span className="px-2 py-1 text-xs bg-white/20 text-white rounded-full">
                            +{project.keywords.length - 3}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </GlassCard>
            ))}
          </div>
        )}

        {/* 빈 상태 */}
        {!isLoading && filteredProjects.length === 0 && (
          <div className="px-4 py-5 sm:p-6">
            <div className="text-center">
              <FontAwesomeIcon icon={faFolder} className="mx-auto h-12 w-12 text-gray-400 mb-4" />
              <h3 className="mt-2 text-sm font-medium text-white">프로젝트가 없습니다.</h3>
              <p className="mt-1 text-sm text-gray-300">
                {(appliedSearchTerm || appliedGen !== 'all') ? '검색 결과가 없습니다.' : '아직 등록된 프로젝트가 없습니다.'}
              </p>
            </div>
          </div>
        )}

        {/* 페이지네이션 */}
        <div className="mt-4 sm:mt-6 flex items-center justify-center space-x-[1vw] sm:space-x-2">
          <RedButton 
            onClick={prevPage} 
            disabled={page === 1 || totalPages <= 1} 
            className="px-[2vw] sm:px-3 py-[1vh] sm:py-1 text-[3vw] sm:text-xs md:text-sm disabled:opacity-50"
          >
            이전
          </RedButton>
          <span className="text-[3vw] sm:text-xs md:text-sm text-[#FFFFFF] whitespace-nowrap">
            {page} / {totalPages || 1}
          </span>
          <RedButton 
            onClick={nextPage} 
            disabled={page === totalPages || totalPages <= 1} 
            className="px-[2vw] sm:px-3 py-[1vh] sm:py-1 text-[3vw] sm:text-xs md:text-sm disabled:opacity-50"
          >
            다음
          </RedButton>
        </div>
      </div>
    </div>
  );
}

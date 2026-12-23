'use client';

import { useEffect, useState } from 'react';

const notice = '운영 백업에서는 조회만 가능합니다.';
const controls = [
  'button', 'a[href="/admin/project/new"]', 'a[href^="/project-edit?"]',
  'input[type="file"]', 'input[placeholder="멤버를 검색하여 추가하세요..."]',
].join(', ');
// Match complete action labels only. A read action may contain the same words.
const actions = new Set([
  '저장', '수정', '수정완료', '사유수정', '삭제', '생성', '추가', '전송', '보내기',
  '블랙리스트추가', '멤버추가', '멤버차단', 'CSV업로드', '대량추가', '이미지변경', '이미지업로드',
  '새이벤트', '이벤트생성', '출석하기', '참여자제거', '새히스토리추가',
  '그룹만들기', '그룹생성', '그룹삭제', '가입', '가입신청', '모임나가기', '승인', '거절',
  '요청', '수락', '좋아요', '좋아요취소', '신고하기', '댓글작성', '게시글작성', '게시글삭제삭제',
]);

function isWrite(control: HTMLElement) {
  if (control.tagName !== 'BUTTON') return true;
  const label = (control.textContent?.trim() || control.title || control.getAttribute('aria-label') || '').replace(/\s/g, '');
  return actions.has(label) || /^선택제거\(\d+명\)$/.test(label)
    || (label === '제거' && !!control.querySelector('svg'))
    || !!control.querySelector('[data-icon="plus"], [data-icon="heart"], [data-icon="flag"], [data-icon="paper-plane"]');
}

function restore(control: HTMLElement) {
  if (!control.hasAttribute('data-review-write')) return;
  control.removeAttribute('data-review-write');
  control.removeAttribute('aria-disabled');
  if (control.title === notice) control.removeAttribute('title');
  if (control.tagName === 'INPUT') control.removeAttribute('disabled');
}

export default function ReadOnlyControls() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    let timer: number;
    function update() {
      document.body.querySelectorAll<HTMLElement>(controls).forEach(control => {
        if (!isWrite(control)) return restore(control);
        if (control.hasAttribute('data-review-write') || control.matches(':disabled')) return;
        control.setAttribute('data-review-write', '');
        control.setAttribute('aria-disabled', 'true');
        if (!control.title) control.title = notice;
        // Selecting a file or an attendance participant immediately triggers a write.
        if (control.tagName === 'INPUT') control.setAttribute('disabled', '');
      });
    }
    function block(event: Event) {
      if (!(event.target instanceof Element)) return;
      const control = event.type === 'submit'
        ? event.target.querySelector<HTMLElement>('button[type="submit"]')
        : event.target.closest<HTMLElement>(controls);
      if (!control || !isWrite(control)) return;
      event.preventDefault();
      event.stopPropagation();
      setVisible(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setVisible(false), 2400);
    }
    // Portal dialogs are mounted outside the app container.
    const observer = new MutationObserver(update);
    observer.observe(document.body, {
      subtree: true, childList: true, characterData: true, attributeFilter: ['disabled', 'data-icon'],
    });
    update();
    const events = ['click', 'auxclick', 'submit'];
    events.forEach(type => document.addEventListener(type, block, true));
    return () => {
      observer.disconnect();
      events.forEach(type => document.removeEventListener(type, block, true));
      window.clearTimeout(timer);
      document.body.querySelectorAll<HTMLElement>('[data-review-write]').forEach(restore);
    };
  }, []);
  return <>
    <style>{`[data-review-write] { opacity: .45 !important; cursor: not-allowed !important; }`}</style>
    {visible && <div role="status" className="pointer-events-none fixed bottom-6 inset-x-4 z-[9999] mx-auto w-fit rounded bg-zinc-800 px-4 py-3 text-sm text-white shadow-lg">{notice}</div>}
  </>;
}

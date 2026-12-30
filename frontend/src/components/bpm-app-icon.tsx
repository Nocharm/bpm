// 앱 아이콘(로그인 화면) — 탭 아이콘 src/app/icon.svg와 같은 그림이라 바꿀 때 둘을 같이 바꾼다.
// 연한 강조색 바탕에 상단 막대 로고와 같은 s(사용자 결정 2026-12-31). 바탕과 s는 강조색 테마를 따르고 네모 안쪽은 늘 흰색이다. 탭 아이콘 쪽 색은 lib/tab-icon.ts가 맞춘다.

export function BpmAppIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false" className={className}>
      <rect width="64" height="64" rx="14" fill="var(--logo-icon-bg, #e1d9ff)" />
      <g transform="translate(10.58 -5.21) scale(0.5638)">
        <g transform="translate(9)">
          <path d="M1.5 93.1 6.3 82.5Q10.4 85.7 16.5 87.7Q22.5 89.7 28.8 89.7Q43.2 89.7 43.2 81Q43.2 77 39.5 75.4Q35.8 73.7 27.9 72.3Q20.1 71 15.3 69.3Q10.4 67.7 6.9 63.8Q3.4 59.9 3.4 52.7Q3.4 43.7 10.6 38Q17.9 32.4 30.8 32.4Q37.2 32.4 43.6 34Q50 35.6 54.2 38.5L49.3 48.8Q41.2 43.4 30.7 43.4Q23.6 43.4 20.1 45.8Q16.6 48.2 16.6 52.1Q16.6 56.4 20.4 58.1Q24.3 59.9 32.4 61.4Q40.1 62.9 44.8 64.5Q49.5 66.2 53 70Q56.4 73.9 56.4 80.8Q56.4 89.7 49 95.2Q41.5 100.8 28.3 100.8Q20.5 100.8 13.2 98.6Q5.9 96.5 1.5 93.1Z" fill="var(--logo-accent, #6a41ff)" />
          <rect x="42.5" y="28.5" width="25" height="25" rx="4.5" fill="#fff" stroke="var(--logo-accent, #6a41ff)" strokeWidth="5" />
          <rect x="-9.5" y="78.5" width="25" height="25" rx="4.5" fill="#fff" stroke="var(--logo-accent, #6a41ff)" strokeWidth="5" />
        </g>
      </g>
    </svg>
  );
}

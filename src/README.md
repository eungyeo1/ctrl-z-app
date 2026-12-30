# src 폴더 구조

```
src/
├── app/              # 화면(라우트). 파일 하나 = 화면 하나 (Expo Router)
│                     # _layout.tsx 는 네비게이션(Stack, Tabs) 설정
├── features/         # 기능별 코드 (예: auth/, rooms/, notes/)
│                     # 화면에서 쓰는 기능 전용 컴포넌트·훅·API 호출을 기능 폴더 안에 둡니다
├── components/
│   ├── ui/           # 공통 UI: Button, Input, Card, Modal 등
│   └── layout/       # 공통 레이아웃: Header, Screen 등
├── services/
│   └── api/          # 서버 통신 공통 설정 (base URL, 요청/에러 처리)
├── mocks/            # 백엔드 연결 전 목업 데이터 (services/api 에서만 사용)
├── hooks/            # 여러 기능에서 함께 쓰는 커스텀 훅
├── theme/            # 디자인 토큰: 색상·간격·글자 스타일
├── constants/        # 공통 상수 (예: 화면에 쓰는 고정 문구, 설정 값)
├── types/            # 여러 곳에서 쓰는 공통 타입 (User, Book, Room 등)
└── utils/            # 작은 공통 함수 (예: notify 안내 팝업)
```

## 규칙

- `app/` 안에는 **화면 파일만** 둡니다. 컴포넌트·훅·유틸은 `app/` 밖에 둡니다.
  (`app/` 안의 모든 파일은 화면으로 인식됩니다.)
- import 할 때는 상대 경로(`../../`) 대신 `@/` 를 사용합니다.
  예: `import { colors } from "@/theme";`
- 색상, 간격, 글자 크기는 숫자나 hex 값을 직접 쓰지 말고 `@/theme` 토큰을 사용합니다.
- 비어 있는 폴더의 `.gitkeep` 은 git에 폴더를 올리기 위한 빈 파일입니다. 그 폴더에 실제 파일이 생기면 지워도 됩니다.
- 라이브러리는 `npm install` 대신 `npx expo install <패키지>` 로 설치합니다. (SDK 버전에 맞는 버전으로 설치됨)

## 신고 결과와 제재 알림 연결 (S-46·S-47)

알림 목록 API를 연결한 브랜치에서 `REPORT_RESULT`와 `REPORT_SANCTION`의 이동 경로에 아래 함수를 사용합니다.

```ts
import { reportNoticeHref } from "@/services/api/reportNotices";

const link = reportNoticeHref(notification.type, notification.deeplink);
```

`/reports/15` 같은 서버 딥링크를 상세 화면의 `reportId` 파라미터로 변환합니다. 강퇴 알림의 `deeplink=null`이면 이동 경로가 생성되지 않아 알림 목록에 문구만 표시됩니다.

두 상세 화면은 공통 인증 클라이언트로 `GET /reports/{reportId}`를 조회합니다. 제재 안내에서는 로그인한 회원이 해당 신고의 피신고자이고 조치가 경고 또는 콘텐츠 삭제일 때 이의제기를 제출할 수 있습니다. 로그인 사용자 모델의 `user.id`에는 서버의 `member_id`를 사용합니다.

기존 목업 알림은 `notificationId`로 열 수 있습니다.

## 목업 데이터 → 실제 API 전환

- 화면은 `@/services/api/*` 함수만 부릅니다. 지금은 이 함수들이 `@/mocks/data.ts` 를 서버 응답 형식(`{ success, data, error }`)으로 돌려줍니다.
- 백엔드 연결 시 각 함수의 `TODO(API)` 주석에 적힌 `request()` 호출로 바꾸면 화면 코드는 그대로 둬도 됩니다.
- 목업 로그인 계정: `test@ctrlz.com` / `password1!` (다른 이메일은 회원가입으로 분기)

### 목업 테스트 값
| 확인할 것 | 방법 |
|---|---|
| 회원가입 (S-31 → S-30 → S-03) | 로그인 화면에 처음 보는 이메일 + 영문·숫자 8자 이상 비밀번호 → 이메일 인증코드 `123456` |
| 비밀번호 재설정 (S-02 → S-32) | 로그인 화면 "비밀번호를 잊으셨나요?" → 메일 보내기 → (개발용) 메일 속 링크 열기 |
| 비공개방 (S-12) | 소년이 온다 → 독서방 둘러보기 → "새벽 독서 모임", 비밀번호 `1234` (5번 틀리면 10분 잠금) |
| 대기열 (S-34) | "광주 이야기 깊게 읽기"(정원 마감) → 대기열 등록 |
| 우선참여권 (S-34-2) | 알림센터 "자리가 났어요!" → "퇴근 후 30분 독서" 우선 참여 |
| 책 등록 요청 (S-06, S-33) | 검색에서 없는 책 검색 → 책 등록 요청. ISBN `9788954682152`로 요청하면 기존 요청과 합쳐짐 |
| 아카이브·내보내기 (S-28, S-29, S-50) | 마이페이지 → 아카이브 |
| 알림센터 (S-51) | 상단 벨 (안 읽은 알림이 있으면 빨간 점) |

### 로그인 가드
`src/app/_layout.tsx`의 `Stack.Protected`가 로그인 여부에 따라 열 수 있는 화면을 나눕니다.
로그인·로그아웃·가입 완료 후에 `router` 로 직접 이동하지 않아도 알맞은 첫 화면으로 자동 이동합니다.
- 아이콘은 `@/components/ui/Icon` (Ionicons) 을 씁니다. 처음 한 번 `npx expo install @expo/vector-icons` 가 필요합니다.

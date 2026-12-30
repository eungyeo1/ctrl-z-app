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

## 서버 API 연결 (FE1)

- 화면은 `@/services/api/*` 함수만 부릅니다. 모든 요청은 `client.ts` 의 `request()` 로 나가고, 응답 형식은 서버와 같은 `{ success, data, error }` 입니다.
- 서버 응답(snake_case) → 앱 타입(camelCase) 변환은 `services/api/mappers.ts` 한곳에 있어요.
- 로그인 토큰은 `expo-secure-store` 에 저장돼서 앱을 다시 켜도 로그인이 유지됩니다. access token 이 만료되면 refresh token 으로 자동 갱신하고, 그것도 실패하면 로그아웃돼요.
- 서버 주소: `http://43.203.57.41:8000/api` (`client.ts` 의 `API_BASE_URL`)

### 서버에 아직 없는 것 (화면에서 처리한 방식)
| 기능 | 지금 동작 |
|---|---|
| 알림 목록 (S-51) | `GET /notifications` 연결 완료 (백엔드 PR #21 배포 전엔 빈 목록). 읽음 처리 API 가 없어서 읽음은 앱 안에서만 기억 → 생기면 `READ_API_READY = true` |
| 내 프로필 `/users/me`, 아카이브, 내보내기, 로그아웃 | 백엔드 `feat/report-sanction` 브랜치에 있음 → 배포되면 바로 동작 (프로필은 그 전엔 홈 API 의 이름 사용) |
| 마이페이지 메모 수 | 셀 API 가 없어서 `-` 표시 |
| 책 요청 상태 조회 (S-33) | 요청 결과 화면이 주소 params 로 상태를 받음 |
| 추천 독서방 | 홈에서 섹션 제거 |
| 최근 검색어 | 앱 안에서만 기억 (앱을 끄면 초기화) |

### 직접 확인할 때
| 확인할 것 | 방법 |
|---|---|
| 회원가입 (S-31 → S-30 → S-03) | 로그인 화면에 가입 안 된 이메일 + 영문·숫자 8자 이상 비밀번호 → 메일로 온 6자리 코드 |
| 비밀번호 재설정 (S-02 → S-32) | "비밀번호를 잊으셨나요?" → 메일 속 링크 (앱이 안 열리면 메일 속 코드를 붙여 넣기) |
| 비공개방 (S-12) | 비밀번호 5번 연속 틀리면 1분 잠금 |
| 소셜 로그인 | Expo Go 에서는 안 되고 `npx expo run:android` 개발용 빌드에서만 |

### 로그인 가드
`src/app/_layout.tsx`의 `Stack.Protected`가 로그인 여부에 따라 열 수 있는 화면을 나눕니다.
로그인·로그아웃·가입 완료 후에 `router` 로 직접 이동하지 않아도 알맞은 첫 화면으로 자동 이동합니다.
- 아이콘은 `@/components/ui/Icon` (Ionicons) 을 씁니다. 처음 한 번 `npx expo install @expo/vector-icons` 가 필요합니다.

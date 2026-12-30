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
├── hooks/            # 여러 기능에서 함께 쓰는 커스텀 훅
├── theme/            # 디자인 토큰: 색상·간격·글자 스타일
├── constants/        # 공통 상수 (예: 화면에 쓰는 고정 문구, 설정 값)
└── types/            # 여러 곳에서 쓰는 공통 타입 (User, Book, Room 등)
```

## 규칙

- `app/` 안에는 **화면 파일만** 둡니다. 컴포넌트·훅·유틸은 `app/` 밖에 둡니다.
  (`app/` 안의 모든 파일은 화면으로 인식됩니다.)
- import 할 때는 상대 경로(`../../`) 대신 `@/` 를 사용합니다.
  예: `import { colors } from "@/theme";`
- 색상, 간격, 글자 크기는 숫자나 hex 값을 직접 쓰지 말고 `@/theme` 토큰을 사용합니다.
- 비어 있는 폴더의 `.gitkeep` 은 git에 폴더를 올리기 위한 빈 파일입니다. 그 폴더에 실제 파일이 생기면 지워도 됩니다.
- 라이브러리는 `npm install` 대신 `npx expo install <패키지>` 로 설치합니다. (SDK 버전에 맞는 버전으로 설치됨)

## 독서방 메모 피드 API 연결

FE2의 독서방 메모 탭에서 FE1의 인증된 `request`와 서버 식별자를 전달합니다.

```tsx
import { RoomMemoFeed } from "@/features/memos/MemoFeed";
import { request } from "@/services/api/client";

<RoomMemoFeed roomId={bookroomId} memberId={memberId} request={request} />
```

`roomId`는 서버의 독서방 ID, `memberId`는 로그인 응답의 회원 ID입니다. 공통 요청 함수가 Bearer 토큰과 토큰 갱신을 담당합니다. 메모 피드는 API 요청 경로에 `/api`를 붙이지 않으므로 공통 클라이언트의 기본 주소에서 처리합니다.

서버 모드에서는 메모 목록과 페이지 이동, 작성·수정·삭제, 스포일러 열람 및 메모 신고를 실제 API로 처리합니다. 기존 예시 경로의 `MemoFeed`는 화면 미리보기용 샘플을 표시합니다.

클러스터 ID가 있는 메모의 ‘같은 장면에 대한 생각’을 열면 64번 API에서 묶음을 조회합니다. 클러스터의 열람 가능 여부를 확인한 뒤 65번 API에서 AI 의견 요약을 불러옵니다. 숨겨졌거나 아직 열람하지 않은 메모가 묶음에 포함되면 요약을 가립니다.

요약 생성에 실패한 경우 66번 API의 `retry_count`를 받아 표시한 뒤 요약을 다시 조회합니다. 세 번의 재시도 후에도 실패하면 67번 명세에 따라 30초 대기 시간을 표시합니다. 목록에 돌아갔다가 같은 클러스터를 열어도 메모 탭이 열린 동안에는 대기 시간이 유지됩니다.

메모 작성의 인용문 OCR(96번)과 독서 흔적 사진 업로드(97번)는 같은 `request`로 `image` 파일을 담은 `FormData`를 보냅니다. 공통 클라이언트가 JSON 헤더를 기본으로 붙이는 경우, 아래처럼 기본 헤더 조건을 바꿔 주세요. Bearer 인증 헤더는 그대로 전달합니다.

```ts
...(init.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
```

브라우저와 React Native가 multipart 경계값을 붙이므로 이 두 호출에는 `Content-Type`을 직접 설정하지 않습니다.

작성에서 인용문 선택을 완료하면 그 사진이 첨부 후보에 추가됩니다. 메모를 먼저 저장한 뒤 받은 `memo_id`에 사진을 한 장씩 첨부하고, 일부 사진이 실패하면 같은 메모에서 남은 사진을 다시 첨부할 수 있습니다. HEIC 사진은 첨부 규격에 맞게 JPEG로 변환합니다.

내 메모의 수정 화면에서는 독서 흔적 사진을 조회·추가·삭제할 수 있습니다. 다른 사람의 메모는 열람 가능한 상태에서 메뉴의 ‘독서 흔적 보기’를 누르면 사진을 조회합니다.

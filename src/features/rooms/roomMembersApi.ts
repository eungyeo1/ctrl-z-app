import type { RoomReportRequest } from "./roomReportsApi";

export type RoomMemberServer = {
  roomId: number;
  memberId: number;
  request: RoomReportRequest;
};

export type RoomMember = {
  id: number;
  name: string;
  progress: string;
};

type ServerMember = {
  member_id: number;
  name?: string | null;
  nickname?: string | null;
  chapter?: number | null;
  current_chapter?: number | null;
  progress_rate?: number | null;
  status?: string | null;
  reading_status?: string | null;
};

const statusLabels: Record<string, string> = {
  reading: "읽는 중",
  paused: "쉬는 중",
  completed: "완독",
};

function isId(value: number) {
  return Number.isSafeInteger(value) && value > 0;
}

function displayName(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function toRoomMember(row: ServerMember): RoomMember {
  const chapter = row.current_chapter ?? row.chapter;
  const rate = row.progress_rate;
  const status = row.reading_status ?? row.status;
  const progress = [
    typeof chapter === "number" && Number.isSafeInteger(chapter) && chapter > 0 ? `${chapter}장` : "",
    typeof rate === "number" && rate >= 0 && rate <= 100 ? `${rate}%` : "",
    typeof status === "string" && Object.hasOwn(statusLabels, status.toLowerCase())
      ? statusLabels[status.toLowerCase()] : "",
  ].filter(Boolean).join(" · ");

  return {
    id: row.member_id,
    name: displayName(row.name) || displayName(row.nickname) || `참여자 ${row.member_id}`,
    progress: progress || "진행 정보 없음",
  };
}

export function createRoomMembersApi({ roomId, memberId, request }: RoomMemberServer) {
  const membersPath = `/rooms/${roomId}/members`;

  async function call<T>(path: string, init?: RequestInit) {
    if (!isId(roomId) || !isId(memberId)) {
      throw new Error("독서방 또는 로그인 정보를 확인할 수 없어요.");
    }

    const result = await request<T>(path, init);
    if (!result.success) {
      throw new Error(result.error?.code === "UNAUTHORIZED"
        ? "로그인이 만료됐어요. 다시 로그인해 주세요."
        : result.error?.message || "멤버 관리 요청을 처리하지 못했어요.");
    }
    return result.data;
  }

  return {
    async list(signal: AbortSignal) {
      const data = await call<{ members: ServerMember[] }>(membersPath, { signal });
      if (!Array.isArray(data?.members) || data.members.some((row) => !isId(row?.member_id))) {
        throw new Error("참여자 목록의 형식을 확인할 수 없어요.");
      }

      const uniqueMembers = new Map(data.members.map((member) => [member.member_id, member]));
      return {
        total: uniqueMembers.size,
        members: [...uniqueMembers.values()].filter((member) => member.member_id !== memberId).map(toRoomMember),
      };
    },
    async kick(targetId: number) {
      if (targetId === memberId) throw new Error("방장은 본인을 강퇴할 수 없어요.");
      if (!isId(targetId)) throw new Error("강퇴할 참여자 정보를 확인할 수 없어요.");

      await call<null>(`${membersPath}/${targetId}`, { method: "DELETE" });
    },
  };
}

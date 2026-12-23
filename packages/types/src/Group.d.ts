export interface Group {
  id: number;
  name: string;
  description?: string;
  category: string;
  max_members?: number;
  current_member_count?: number;
  thumbnail_url?: string;
  owner_id: string;
  owner_name: string;
  owner_gen: number;
  like_count?: number;
  is_liked?: boolean;
  membership_status?: MyGroupMembership['status'] | 'none';
  deadline?: string;  // 마감 기한 추가
  created_at: string;  // 생성 시간 추가
}

export interface GroupMember {
  member_id: string;
  role: string;
  name: string;
  gen: number;
}

export interface MyGroupMembership {
  group_id: number;
  member_id: string;
  status: 'approved' | 'pending' | 'rejected';
  role: string;
}

export interface GroupJoinRequest {
  member_id: string;
  id: number;
  name: string;
  gen: number;
}

export interface GroupNote {
  id: number;
  post_id: number;
  title: string;
  content: string;
  category?: string;
  post_type?: string;
}

export interface GroupLike {
  id: number;
  group_id: number;
  member_id: string;
  created_at: string;
}

export interface GroupLikeToggleResponse {
  liked: boolean;
  like_count: number;
  message: string;
}

export interface GroupLikeInfo {
  like_count: number;
  recent_likers: Array<{
    member_id: string;
    name: string;
    gen: number;
    liked_at: string;
  }>;
}

export interface GroupDeleteResponse {
  message: string;
}

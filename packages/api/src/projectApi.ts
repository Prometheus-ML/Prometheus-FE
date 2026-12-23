import { ApiClient } from './apiClient';
import {
  CreateProjectRequest,
  CreateProjectDto,
  GetprojectRequest,
  GetprojectDto,
  GetProjectDto,
  UpdateProjectRequest,
  UpdateProjectDto,
  DeleteProjectDto,
  AddProjectMemberRequest,
  AddProjectMemberDto,
  GetProjectMembersRequest,
  GetProjectMembersDto,
  UpdateProjectMemberRequest,
  UpdateProjectMemberDto,
  RemoveProjectMemberDto,
  GetMemberProjectHistoryRequest,
  GetMemberProjectHistoryDto,
  AddProjectLikeRequest,
  AddProjectLikeDto,
  RemoveProjectLikeDto
} from './dto/project.dto';

export class ProjectApi {
  private apiClient: ApiClient;

  constructor(apiClient: ApiClient) {
    this.apiClient = apiClient;
  }

  async create(formData: any): Promise<CreateProjectDto> {
    try {
      // Transform form data to match API requirements
      const data: CreateProjectRequest = {
        title: formData.title.trim(),
        keywords: formData.keywords?.length > 0 ? formData.keywords : null,
        description: formData.description?.trim() || null,
        github_url: formData.github_url?.trim() || null,
        demo_url: formData.demo_url?.trim() || null,
        panel_url: formData.panel_url?.trim() || null,
        thumbnail_url: formData.thumbnail_url?.trim() || null,
        gen: formData.gen || 1, // Default to gen 1 if not provided
        status: formData.status || 'active' // Default to active if not provided
      };
      
      // Admin API 사용 (관리자 전용)
      const response = await this.apiClient.post<CreateProjectDto>('/admin/projects', data);
      
      // 프로젝트 생성 후 팀원 추가 처리
      if (formData.members && Array.isArray(formData.members) && formData.members.length > 0) {
        const projectId = response.project.id;
        for (const member of formData.members) {
          try {
            await this.addMember(projectId, {
              member_id: member.member_id,
              role: member.role,
              contribution: member.contribution
            });
          } catch (memberError) {
            console.warn(`Failed to add member ${member.member_id}:`, memberError);
          }
        }
      }
      
      return response;
    } catch (error: any) {
      console.error('Error creating project:', error);
      throw new Error(error.message || 'Failed to create project');
    }
  }

  async list(params?: GetprojectRequest): Promise<GetprojectDto> {
    try {
      const sp = new URLSearchParams();
      if (params?.page) sp.set('page', String(params.page));
      if (params?.size) sp.set('size', String(params.size));
      if (params?.gen) sp.set('gen', String(params.gen));
      if (params?.max_gen !== undefined) sp.set('max_gen', String(params.max_gen));
      if (params?.status) sp.set('status', params.status);
      if (params?.search) sp.set('search', params.search);
      if (params?.keywords) sp.set('keywords', params.keywords.join(','));
      if (params?.sort_by) sp.set('sort_by', params.sort_by);
      if (params?.sort_order) sp.set('sort_order', params.sort_order);
      
      const query = sp.toString() ? `?${sp.toString()}` : '';
      const url = `/projects${query}`;
      
      const response = await this.apiClient.get<GetprojectDto>(url);
      return response;
    } catch (error: any) {
      console.error('Error fetching project:', error);
      throw new Error(error.message || 'Failed to fetch project');
    }
  }

  async get(projectId: number | string): Promise<GetProjectDto> {
    try {
      const response = await this.apiClient.get<GetProjectDto>(`/projects/${projectId}`);
      return response;
    } catch (error: any) {
      console.error(`Error fetching project ${projectId}:`, error);
      throw new Error(error.message || 'Failed to fetch project');
    }
  }

  async update(projectId: number | string, data: UpdateProjectRequest): Promise<UpdateProjectDto> {
    try {
      const response = await this.apiClient.put<UpdateProjectDto>(`/projects/${projectId}`, data);
      return response;
    } catch (error: any) {
      console.error(`Error updating project ${projectId}:`, error);
      throw new Error(error.message || 'Failed to update project');
    }
  }

  async remove(projectId: number | string): Promise<DeleteProjectDto> {
    try {
      const response = await this.apiClient.delete<DeleteProjectDto>(`/projects/${projectId}`);
      return response;
    } catch (error: any) {
      console.error(`Error deleting project ${projectId}:`, error);
      throw new Error(error.message || 'Failed to delete project');
    }
  }

  async addMember(projectId: number | string, data: AddProjectMemberRequest): Promise<AddProjectMemberDto> {
    try {
      const response = await this.apiClient.post<AddProjectMemberDto>(`/admin/projects/${projectId}/members`, data);
      return response;
    } catch (error: any) {
      console.error(`Error adding member to project ${projectId}:`, error);
      throw new Error(error.message || 'Failed to add project member');
    }
  }

  async listMembers(projectId: number | string, params?: GetProjectMembersRequest): Promise<GetProjectMembersDto> {
    try {
      const sp = new URLSearchParams();
      if (params?.page) sp.set('page', String(params.page));
      if (params?.size) sp.set('size', String(params.size));
      if (params?.role) sp.set('role', params.role);
      
      const query = sp.toString() ? `?${sp.toString()}` : '';
      const url = `/projects/${projectId}/members${query}`;
      
      const response = await this.apiClient.get<GetProjectMembersDto>(url);
      return response;
    } catch (error: any) {
      console.error(`Error fetching members for project ${projectId}:`, error);
      throw new Error(error.message || 'Failed to fetch project members');
    }
  }

  async updateMember(projectId: number | string, memberId: string, data: UpdateProjectMemberRequest): Promise<UpdateProjectMemberDto> {
    try {
      const response = await this.apiClient.put<UpdateProjectMemberDto>(`/projects/${projectId}/members/${memberId}`, data);
      return response;
    } catch (error: any) {
      console.error(`Error updating member ${memberId} in project ${projectId}:`, error);
      throw new Error(error.message || 'Failed to update project member');
    }
  }

  async removeMember(projectId: number | string, memberId: string): Promise<RemoveProjectMemberDto> {
    try {
      const response = await this.apiClient.delete<RemoveProjectMemberDto>(`/admin/projects/${projectId}/members/${memberId}`);
      return response;
    } catch (error: any) {
      console.error(`Error removing member ${memberId} from project ${projectId}:`, error);
      throw new Error(error.message || 'Failed to remove project member');
    }
  }

  async memberHistory(memberId: string, params?: GetMemberProjectHistoryRequest): Promise<GetMemberProjectHistoryDto> {
    try {
      const sp = new URLSearchParams();
      if (params?.page) sp.set('page', String(params.page));
      if (params?.size) sp.set('size', String(params.size));
      if (params?.status) sp.set('status', params.status);
      if (params?.gen) sp.set('gen', String(params.gen));
      
      const query = sp.toString() ? `?${sp.toString()}` : '';
      const url = `/projects/member/${memberId}/history${query}`;
      
      const response = await this.apiClient.get<GetMemberProjectHistoryDto>(url);
      return response;
    } catch (error: any) {
      console.error(`Error fetching project history for member ${memberId}:`, error);
      throw new Error(error.message || 'Failed to fetch member project history');
    }
  }

  // Admin용: 모든 프로젝트 조회 (관리자 전용)
  async listForAdmin(params?: { page?: number; size?: number }): Promise<GetprojectDto> {
    try {
      const sp = new URLSearchParams();
      if (params?.page) sp.set('page', String(params.page));
      if (params?.size) sp.set('size', String(params.size));
      
      const query = sp.toString() ? `?${sp.toString()}` : '';
      const url = `/admin/projects/${query}`.replace(/\/$/, query ? '/' : '');
      
      const response = await this.apiClient.get<GetprojectDto>(url);
      return response;
    } catch (error: any) {
      console.error('Error fetching projects for admin:', error);
      throw new Error(error.message || 'Failed to fetch projects for admin');
    }
  }

  // Admin용: 프로젝트 삭제 (관리자 전용)
  async removeForAdmin(projectId: number | string): Promise<DeleteProjectDto> {
    try {
      const response = await this.apiClient.delete<DeleteProjectDto>(`/admin/projects/${projectId}`);
      return response;
    } catch (error: any) {
      console.error(`Error deleting project ${projectId} for admin:`, error);
      throw new Error(error.message || 'Failed to delete project');
    }
  }

  // Admin용: 프로젝트 수정 (관리자 전용)
  async updateForAdmin(projectId: number | string, data: UpdateProjectRequest): Promise<UpdateProjectDto> {
    try {
      const response = await this.apiClient.put<UpdateProjectDto>(`/admin/projects/${projectId}`, data);
      return response;
    } catch (error: any) {
      console.error(`Error updating project ${projectId} for admin:`, error);
      throw new Error(error.message || 'Failed to update project for admin');
    }
  }

  // Admin용: 프로젝트 멤버 수정 (관리자 전용)
  async updateMemberForAdmin(projectId: number | string, memberId: string, data: UpdateProjectMemberRequest): Promise<UpdateProjectMemberDto> {
    try {
      const response = await this.apiClient.put<UpdateProjectMemberDto>(`/admin/projects/${projectId}/members/${memberId}`, data);
      return response;
    } catch (error: any) {
      console.error(`Error updating member ${memberId} in project ${projectId} for admin:`, error);
      throw new Error(error.message || 'Failed to update project member');
    }
  }

  // 프로젝트 좋아요 추가
  async addLike(projectId: number | string): Promise<AddProjectLikeDto> {
    try {
      const response = await this.apiClient.post<AddProjectLikeDto>(`/projects/${projectId}/like`, {});
      return response;
    } catch (error: any) {
      console.error(`Error adding like to project ${projectId}:`, error);
      throw new Error(error.message || 'Failed to add like');
    }
  }

  // 프로젝트 좋아요 제거
  async removeLike(projectId: number | string): Promise<RemoveProjectLikeDto> {
    try {
      const response = await this.apiClient.delete<RemoveProjectLikeDto>(`/projects/${projectId}/like`);
      return response;
    } catch (error: any) {
      console.error(`Error removing like from project ${projectId}:`, error);
      throw new Error(error.message || 'Failed to remove like');
    }
  }

  // getWithMembers 메소드는 백엔드에서 지원하지 않아 제거됨
  // 필요시 get() 메소드와 listMembers() 메소드를 따로 호출하여 조합 사용

  // getStats 메소드는 백엔드에서 지원하지 않아 제거됨

  // search 메소드는 백엔드에서 지원하지 않아 제거됨
  // 필요시 list() 메소드의 search 파라미터 사용 (단, 백엔드에서 실제 검색 기능 구현 필요)
}



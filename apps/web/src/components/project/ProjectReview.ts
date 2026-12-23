'use client';

import { createContext } from 'react';
import type { Project, ProjectMember } from '@prometheus-fe/types';

export type ReviewedProject = Project & {
  team: (Pick<ProjectMember, 'member_name' | 'member_gen' | 'role' | 'contribution'> & { id: number })[];
};

// Only the authenticated staging layout provides a read-only list.
export const ProjectReview = createContext<ReviewedProject[] | null>(null);

export function reviewProjectUrl(id: number) {
  return '/project-detail?id=' + id + '&review=1';
}

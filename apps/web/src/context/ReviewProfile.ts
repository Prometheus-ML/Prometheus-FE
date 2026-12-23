'use client';

import { createContext } from 'react';
import type { MyProfileResponse } from '@prometheus-fe/types';

// The read-only gateway masks contact fields. Keep this snapshot in memory only.
export type ReviewProfile = MyProfileResponse;
export const ReviewProfileContext = createContext<ReviewProfile | null>(null);

import { getApiClient } from "@repo/shared";
import {
  DashboardOverviewResponseDTO,
  EmotionDashboardChartItemDTO,
  FeedbackAccuracySummaryDTO,
  FeedbackListItemDTO,
} from "@/models/emotion/adminEmotionDTO";

import { PageResponse, Pagination } from "@repo/shared";

export interface AdminFeedbackQuery extends Pagination {
  isAccurate?: boolean;

  search?: string;
}

export const getEmotionDashboardOverview = async (
  token: string,
): Promise<DashboardOverviewResponseDTO> => {
  try {
    const response = await getApiClient().get<DashboardOverviewResponseDTO>(
      "/admin/emotion/dashboard",
      {},
    );

    return response as any;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const getEmotionDashboardCharts = async (
  token: string,
  from?: string,
  to?: string,
): Promise<EmotionDashboardChartItemDTO[]> => {
  try {
    const response = await getApiClient().get<EmotionDashboardChartItemDTO[]>(
      "/admin/emotion/dashboard/charts",
      {
        params: { from, to },
      },
    );

    return response as any;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const getFeedbacks = async (
  token: string,
  query: AdminFeedbackQuery,
): Promise<PageResponse<FeedbackListItemDTO>> => {
  try {
    const response = await getApiClient().get<
      PageResponse<FeedbackListItemDTO>
    >("/admin/emotion/feedbacks", {
      params: query,
    });

    return response as any;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const getFeedbackAccuracySummary = async (
  token: string,
): Promise<FeedbackAccuracySummaryDTO> => {
  try {
    const response = await getApiClient().get<FeedbackAccuracySummaryDTO>(
      "/admin/emotion/feedbacks/accuracy",
      {},
    );

    return response as any;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

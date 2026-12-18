import { http } from '../../lib/http';

export interface ApplicationSummaryDto {
  id: string;
  applicantUserId: string;
  applicantName: string;
  applicantPhone: string;
  applicantEmail: string;
  facilityName: string;
  facilityAddress: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  rejectionReason: string | null;
  reviewerEmail: string | null;
  submittedAt: string;
  reviewedAt: string | null;
}

export interface ApplicationListResponse {
  pending: ApplicationSummaryDto[];
  processed: ApplicationSummaryDto[];
}

export interface ApplicationDocumentDto {
  id: string;
  docType: string;
  title: string;
  fileMeta: string;
  fileUrl: string | null;
  viewedByAdmin: boolean;
}

export interface ApplicationReviewDto {
  id: string;
  reviewerUserId: string;
  reviewerEmail: string | null;
  decision: 'APPROVED' | 'REJECTED';
  reason: string | null;
  createdAt: string;
}

export interface ApplicationDetailResponse {
  id: string;
  applicantUserId: string;
  applicantName: string;
  applicantPhone: string;
  applicantEmail: string;
  reviewerEmail: string | null;
  facilityName: string;
  facilityAddress: string;
  facilityDescription: string | null;
  facilityCourtType: string;
  facilityPhotoCount: number;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  rejectionReason: string | null;
  approvedVenueId: string | null;
  submittedAt: string;
  reviewedAt: string | null;
  documents: ApplicationDocumentDto[];
  reviews: ApplicationReviewDto[];
}

export interface ApproveApplicationResponse {
  applicationId: string;
  status: string;
  applicantUserId: string;
  applicantName: string;
  venueId: string;
  facilityName: string;
  reviewerEmail: string;
  reviewedAt: string;
}

export interface RejectApplicationResponse {
  applicationId: string;
  status: string;
  reason: string;
  reviewerEmail: string;
  reviewedAt: string;
}

export async function listApplications(
  token: string,
  signal?: AbortSignal,
): Promise<ApplicationListResponse> {
  const { data } = await http.get<ApplicationListResponse>('/admin/applications', {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });
  return data;
}

export async function getApplicationDetail(
  token: string,
  applicationId: string,
  signal?: AbortSignal,
): Promise<ApplicationDetailResponse> {
  const { data } = await http.get<ApplicationDetailResponse>(
    `/admin/applications/${applicationId}`,
    {
      headers: { Authorization: `Bearer ${token}` },
      signal,
    },
  );
  return data;
}

export async function markDocumentViewed(
  token: string,
  applicationId: string,
  documentId: string,
): Promise<ApplicationDocumentDto> {
  const { data } = await http.patch<ApplicationDocumentDto>(
    `/admin/applications/${applicationId}/documents/${documentId}/viewed`,
    undefined,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  return data;
}

export async function approveApplication(
  token: string,
  applicationId: string,
): Promise<ApproveApplicationResponse> {
  const { data } = await http.post<ApproveApplicationResponse>(
    `/admin/applications/${applicationId}/approve`,
    undefined,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  return data;
}

export async function rejectApplication(
  token: string,
  applicationId: string,
  reason: string,
): Promise<RejectApplicationResponse> {
  const { data } = await http.post<RejectApplicationResponse>(
    `/admin/applications/${applicationId}/reject`,
    { reason },
    { headers: { Authorization: `Bearer ${token}` } },
  );
  return data;
}

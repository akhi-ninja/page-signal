import type { DefineComponent } from 'vue';
import type { SubmissionReviewOptions } from '@pagesignal/submission-ui';

export type SubmissionReviewProps = SubmissionReviewOptions & {
  onExportOnce?: SubmissionReviewOptions['onExport'];
};
export declare const SubmissionReview: DefineComponent<SubmissionReviewProps>;

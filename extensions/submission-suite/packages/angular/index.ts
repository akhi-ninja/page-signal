import {
  afterNextRender, Component, ElementRef, EventEmitter, Input, Output, ViewChild,
  type OnChanges, type OnDestroy
} from '@angular/core';
import { mountSubmissionReview, type SubmissionReviewHandle, type SubmissionReviewOptions } from '@pagesignal/submission-ui';
import type { ReviewSession, ReviewSnapshot, ReviewedSubmission } from '@pagesignal/review';

@Component({
  selector: 'ps-submission-review',
  standalone: true,
  template: '<div #host></div>'
})
export class SubmissionReviewComponent implements OnChanges, OnDestroy {
  @Input({ required: true }) session!: ReviewSession;
  @Input({ required: true }) reviewer!: string;
  @Input() version?: number;
  @Output() readonly reviewChange = new EventEmitter<ReviewSnapshot>();
  @Output() readonly reviewError = new EventEmitter<Error>();
  @Output() readonly reviewExport = new EventEmitter<ReviewedSubmission>();
  @ViewChild('host', { static: true }) private host!: ElementRef<HTMLElement>;
  private view?: SubmissionReviewHandle;

  constructor() {
    afterNextRender(() => {
      this.view = mountSubmissionReview(this.host.nativeElement, this.options());
    });
  }

  ngOnChanges(): void {
    this.view?.update(this.options());
  }

  ngOnDestroy(): void {
    this.view?.destroy();
  }

  private options(): SubmissionReviewOptions {
    return {
      session: this.session,
      reviewer: this.reviewer,
      version: this.version,
      onChange: snapshot => this.reviewChange.emit(snapshot),
      onError: error => this.reviewError.emit(error),
      onExport: result => this.reviewExport.emit(result)
    };
  }
}

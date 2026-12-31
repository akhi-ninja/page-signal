import {
  afterNextRender, Component, ElementRef, EventEmitter, Input, Output, ViewChild,
  type OnChanges, type OnDestroy
} from '@angular/core';
import { mountSubmissionReview, type SubmissionReviewHandle, type SubmissionReviewOptions } from '@pagesignal/submission-ui';
import type { ReviewSession, ReviewSnapshot, ReviewedSubmission } from '@pagesignal/review';

// An output subscription can change independently of Angular inputs or
// rendering. Notify the shared view on the first and last subscription.
class ExportEmitter extends EventEmitter<ReviewedSubmission> {
  private listeners = 0;
  constructor(private readonly changed: (bound: boolean) => void) { super(); }

  override subscribe(...args: Parameters<EventEmitter<ReviewedSubmission>['subscribe']>) {
    const subscription = super.subscribe(...args);
    if (++this.listeners === 1) this.changed(true);
    subscription.add(() => {
      if (--this.listeners === 0) this.changed(false);
    });
    return subscription;
  }
}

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
  @Output() readonly reviewExport: EventEmitter<ReviewedSubmission> = new ExportEmitter(bound => {
    this.exportBound = bound;
    this.view?.update(this.options());
  });
  @ViewChild('host', { static: true }) private host!: ElementRef<HTMLElement>;
  private view?: SubmissionReviewHandle;
  private exportBound = false;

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
      onExport: this.exportBound ? result => this.reviewExport.emit(result) : undefined
    };
  }
}

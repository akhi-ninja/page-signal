import { createElement, useEffect, useRef } from 'react';
import { mountSubmissionReview } from '@pagesignal/submission-ui';

export function SubmissionReview(options) {
  const host = useRef(null);
  const view = useRef(null);
  useEffect(() => {
    if (view.current) view.current.update(options);
    else view.current = mountSubmissionReview(host.current, options);
  }, [options]);
  useEffect(() => () => {
    view.current?.destroy();
    view.current = null;
  }, []);
  return createElement('div', { ref: host });
}

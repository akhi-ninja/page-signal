import { defineComponent, h, onBeforeUnmount, onMounted, ref, toRaw, watch } from 'vue';
import { mountSubmissionReview } from '@pagesignal/submission-ui';

const listening = handler => typeof handler === 'function' ||
  (Array.isArray(handler) && handler.some(fn => typeof fn === 'function'));

export const SubmissionReview = defineComponent({
  name: 'SubmissionReview',
  props: {
    session: { type: Object, required: true },
    reviewer: { type: String, required: true },
    version: Number,
    // Vue skips updates for changes to declared emit listeners alone. Track
    // these as reactive props while retaining @export and @export.once.
    onExport: [Function, Array],
    onExportOnce: [Function, Array]
  },
  emits: ['change', 'error'],
  setup(props, { emit }) {
    const host = ref(null);
    const exportedOnce = ref(false);
    let view;
    function deliver(result) {
      if (listening(props.onExportOnce)) exportedOnce.value = true;
      emit('export', result);
    }
    const options = () => ({
      session: toRaw(props.session),
      reviewer: props.reviewer,
      version: props.version,
      onChange: snapshot => emit('change', snapshot),
      onError: error => emit('error', error),
      onExport: listening(props.onExport) || (listening(props.onExportOnce) && !exportedOnce.value)
        ? deliver : undefined
    });
    onMounted(() => { view = mountSubmissionReview(host.value, options()); });
    watch(options, next => view?.update(next), { flush: 'post' });
    onBeforeUnmount(() => view?.destroy());
    return () => h('div', { ref: host });
  }
});

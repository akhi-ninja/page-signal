import { defineComponent, h, onBeforeUnmount, onMounted, ref, toRaw, watch } from 'vue';
import { mountSubmissionReview } from '@pagesignal/submission-ui';

export const SubmissionReview = defineComponent({
  name: 'SubmissionReview',
  props: {
    session: { type: Object, required: true },
    reviewer: { type: String, required: true },
    version: Number
  },
  emits: ['change', 'error', 'export'],
  setup(props, { emit }) {
    const host = ref(null);
    let view;
    const options = () => ({
      session: toRaw(props.session),
      reviewer: props.reviewer,
      version: props.version,
      onChange: snapshot => emit('change', snapshot),
      onError: error => emit('error', error),
      onExport: result => emit('export', result)
    });
    onMounted(() => { view = mountSubmissionReview(host.value, options()); });
    watch(options, next => view?.update(next), { flush: 'post' });
    onBeforeUnmount(() => view?.destroy());
    return () => h('div', { ref: host });
  }
});

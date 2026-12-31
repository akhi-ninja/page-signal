# @pagesignal/submission-vue

Vue 3.3+ component for property submission review. Keep the session in a `shallowRef` so SDK methods operate on the original instance. Create it using `new ReviewSession(await importDocuments(Array.from(files)))` with the review and submission SDKs.

```vue
<script setup>
import { SubmissionReview } from '@pagesignal/submission-vue';
import '@pagesignal/submission-ui/style.css';

defineProps(['session', 'reviewer', 'version']);
const emit = defineEmits(['snapshot', 'failure', 'save']);
</script>

<template>
  <SubmissionReview :session="session" :reviewer="reviewer" :version="version"
    @change="emit('snapshot', $event)"
    @error="emit('failure', $event)"
    @export="emit('save', $event)" />
</template>
```

Pass the latest snapshot version after an external edit. The events deliver a snapshot, Error, and reviewed JSON object respectively. **Export JSON** requires signoff and an `@export` listener. A one-time listener (`@export.once`) receives one export. The host handles persistence and delivery. The shared stylesheet is optional.

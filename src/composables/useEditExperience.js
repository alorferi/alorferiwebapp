import { inject, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { matchedRouteKey, onBeforeRouteLeave } from 'vue-router';

export function useEditExperience(discardMessage, isAuthenticated = () => true) {
    const dirty = ref(false);
    const editForm = ref(null);
    let baseline = '';
    const snapshot = () => JSON.stringify(Array.from(editForm.value?.querySelectorAll('input[name], textarea[name], select[name]') || []).map(input => [input.name, input.value, ['radio', 'checkbox'].includes(input.type) ? input.checked : null]));
    const capture = () => { if (editForm.value) baseline = snapshot(); };
    onMounted(capture);
    watch(editForm, capture, { flush: 'post' });
    const markDirty = () => { dirty.value = editForm.value ? snapshot() !== baseline : true; };
    const markSaved = () => { capture(); dirty.value = false; };
    const leave = event => { if (dirty.value) { event.preventDefault(); event.returnValue = ''; } };
    onMounted(() => window.addEventListener('beforeunload', leave));
    onBeforeUnmount(() => window.removeEventListener('beforeunload', leave));
    if (inject(matchedRouteKey, null)) onBeforeRouteLeave(() => !isAuthenticated() || !dirty.value || window.confirm(discardMessage()));
    return { editForm, dirty, markDirty, markSaved };
}

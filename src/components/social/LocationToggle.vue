<template>
    <label class="ui-location-toggle">
        <input ref="input" type="checkbox" :checked="checked" :disabled="disabled" @change="changed" />
        <i class="fas fa-location-crosshairs" aria-hidden="true" />
        <span>{{ label }}</span>
    </label>
</template>
<script setup>
import { nextTick, ref } from 'vue';
const props = defineProps({ checked: Boolean, disabled: Boolean, label: { type: String, required: true } });
const emit = defineEmits(['change']);
const input = ref(null);
function changed(event) {
    emit('change', event.target.checked);
    nextTick(() => { if (input.value) input.value.checked = props.checked; });
}
</script>

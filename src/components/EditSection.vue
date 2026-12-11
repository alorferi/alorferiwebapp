<template>
    <section class="edit-panel" :aria-labelledby="id">
        <div class="edit-section-heading"><h2 :id="id">{{ title }}</h2><p v-if="description">{{ description }}</p></div>
        <div class="edit-section-body"><slot /></div>
    </section>
</template>
<script>
export default { name: 'EditSection', props: { id: { type: String, required: true }, title: { type: String, required: true }, description: { type: String, default: '' } } };
</script>

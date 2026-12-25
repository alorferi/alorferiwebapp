<template>
    <div class="edit-field edit-field-wide">
        <label for="username">{{ copy.label }}</label>
        <input id="username" name="username" class="ui-field" type="text" :value="modelValue" maxlength="255"
            autocomplete="off" autocapitalize="none" :spellcheck="false" :disabled="disabled"
            aria-describedby="username-hint username-preview username-status username-error"
            :aria-invalid="errors.username || state === 'invalid' || state === 'taken' ? 'true' : undefined"
            @input="$emit('update:modelValue', $event.target.value)" />
        <p id="username-hint" class="edit-hint">{{ copy.hint }}</p>
        <p id="username-preview" class="edit-hint reader-intro">{{ preview }}</p>
        <p id="username-status" class="edit-hint" role="status" aria-live="polite">{{ copy[state] || '' }}</p>
        <p v-if="errors.username" id="username-error" class="edit-error">{{ errors.username.join(' ') }}</p>
    </div>
</template>
<script>
import api from '@/api';
const text = {
    bn: {
        label: 'ইউজারনেম (ঐচ্ছিক)', hint: 'বাংলা বা ইংরেজি অক্ষর, সংখ্যা, ডট, হাইফেন ও আন্ডারস্কোর ব্যবহার করুন। অন্তত একটি অক্ষর থাকতে হবে; সর্বোচ্চ ২৫৫ অক্ষর।',
        checking: 'ইউজারনেম যাচাই হচ্ছে…', available: 'ইউজারনেমটি ব্যবহার করতে পারবেন।', taken: 'ইউজারনেমটি ইতিমধ্যে ব্যবহৃত বা সংরক্ষিত।',
        invalid: 'ইউজারনেমটি গ্রহণযোগ্য নয় অথবা সংরক্ষিত নাম।', failed: 'এখন যাচাই করা যায়নি। সংরক্ষণের সময় আবার যাচাই হবে।',
        empty: 'ইউজারনেম না থাকলে আপনার আইডির লিংক ব্যবহার হবে। পুরোনো লিংকও কাজ করবে।'
    },
    en: {
        label: 'Username (optional)', hint: 'Use letters, numbers, dots, hyphens or underscores, with at least one letter. Bengali is supported. Maximum 255 characters.',
        checking: 'Checking username…', available: 'This username is available.', taken: 'This username is already used or reserved.',
        invalid: 'This username is invalid or reserved.', failed: 'Could not check now. It will be checked again when you save.',
        empty: 'Without a username, your ID link is used. Previous links will still work.'
    }
};
export default {
    props: { modelValue: { type: String, default: '' }, userId: [String, Number], disabled: Boolean, errors: { type: Object, default: () => ({}) } },
    emits: ['update:modelValue'],
    data: () => ({ state: '', checkVersion: 0 }),
    computed: {
        copy() { return text[this.$i18n.locale] || text.en; },
        preview() { return 'alorferi.com/' + (this.modelValue || 'users/' + this.userId); }
    },
    watch: { modelValue: { immediate: true, handler() { this.schedule(); } } },
    beforeUnmount() { clearTimeout(this.timer); this.cancel?.abort(); },
    methods: {
        schedule() {
            clearTimeout(this.timer);
            this.cancel?.abort();
            const version = ++this.checkVersion;
            const username = this.modelValue;
            if (!username) { this.state = 'empty'; return; }
            if (!/^[\p{L}\p{N}_][\p{L}\p{M}\p{N}_.-]{0,254}$/u.test(username) || !/\p{L}/u.test(username)) { this.state = 'invalid'; return; }
            this.state = 'checking';
            this.timer = setTimeout(async () => {
                this.cancel = new AbortController();
                try {
                    const response = await api.get(this.$apiServerBaseUrl + '/api/users/username-availability', {
                        params: { username }, signal: this.cancel.signal,
                        headers: { Authorization: 'Bearer ' + this.$stores.auth.access_token }
                    });
                    if (version === this.checkVersion) this.state = response.data.data.available ? 'available' : 'taken';
                } catch (error) {
                    if (version === this.checkVersion && !this.cancel.signal.aborted) this.state = error.response?.status === 422 ? 'invalid' : 'failed';
                }
            }, 400);
        }
    }
};
</script>

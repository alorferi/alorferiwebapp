<template>
    <div ref="anchor" class="social-reaction-control" @pointerenter="enter" @pointerleave="leave">
        <button ref="trigger" type="button" class="ui-button ui-button-link social-reaction-trigger" :disabled="disabled"
            :aria-pressed="!!reaction" :style="selected ? { color: selected.color } : undefined"
            :aria-label="buttonLabel" @click="toggle" @keydown.down.prevent="openPicker(true)"
            @keydown.up.prevent="openPicker(true)" @pointerdown="press" @pointerup="releasePress"
            @pointercancel="releasePress" @pointermove="move" @contextmenu.prevent>
            <span v-if="selected" class="social-reaction-emoji" aria-hidden="true">{{ selected.emoji }}</span>
            <i v-else class="far fa-thumbs-up" aria-hidden="true" />{{ selected ? label(selected) : label(reactions[0]) }}
        </button>
        <button type="button" class="ui-button ui-button-link social-reaction-more" :disabled="disabled"
            :aria-label="chooseLabel" aria-haspopup="menu" :aria-expanded="open" :aria-controls="menuId"
            @click="open ? closePicker() : openPicker(true)">▾</button>
        <Teleport to="body">
            <div v-if="open" :id="menuId" ref="menu" role="menu" :aria-label="chooseLabel" class="social-reaction-picker"
                :style="position" @pointerenter="cancelClose" @pointerleave="leave" @keydown="navigate">
                <button v-for="item in reactions" :key="item.type" type="button" role="menuitemradio"
                    :aria-label="label(item)" :title="label(item)" :aria-checked="selected?.type === item.type"
                    @click="choose(item)"><span aria-hidden="true">{{ item.emoji }}</span><small>{{ label(item) }}</small></button>
            </div>
        </Teleport>
    </div>
</template>
<script>
import { createUiId } from '@/components/ui/id';
import { reactionFor, reactions } from './reactions';
export default {
    props: { reaction: Object, disabled: Boolean },
    emits: ['toggle', 'select'],
    data: () => ({ open: false, position: {}, menuId: createUiId('post-reactions'), reactions, blockedUntil: 0 }),
    computed: {
        selected() { return reactionFor(this.reaction); },
        bengali() { return this.$stores.language.activeLanguage === 'bn'; },
        chooseLabel() { return this.bengali ? 'প্রতিক্রিয়া বেছে নিন' : 'Choose a reaction'; },
        buttonLabel() { return this.selected ? (this.bengali ? 'প্রতিক্রিয়া সরান: ' : 'Remove reaction: ') + this.label(this.selected) : this.label(reactions[0]); }
    },
    watch: { disabled(value) { if (value) this.closePicker(); } },
    mounted() {
        document.addEventListener('pointerdown', this.outside);
        window.addEventListener('scroll', this.scroll, true);
        window.addEventListener('resize', this.closePicker);
    },
    beforeUnmount() {
        this.closePicker();
        document.removeEventListener('pointerdown', this.outside);
        window.removeEventListener('scroll', this.scroll, true);
        window.removeEventListener('resize', this.closePicker);
    },
    methods: {
        label(item) { return item[this.bengali ? 'bn' : 'en']; },
        enter(event) { if (event.pointerType === 'mouse') { this.cancelClose(); this.hoverTimer = setTimeout(() => this.openPicker(), 200); } },
        leave(event) { if (event.pointerType === 'mouse') { clearTimeout(this.hoverTimer); this.closeTimer = setTimeout(this.closePicker, 250); } },
        cancelClose() { clearTimeout(this.closeTimer); },
        press(event) {
            if (event.pointerType === 'mouse' || this.disabled) return;
            this.longPressed = false;
            this.start = { x: event.clientX, y: event.clientY };
            this.pressTimer = setTimeout(() => { this.longPressed = true; this.blockedUntil = Date.now() + 900; this.openPicker(); }, 500);
        },
        cancelPress() { clearTimeout(this.pressTimer); },
        releasePress() {
            this.cancelPress();
            if (this.longPressed) this.blockedUntil = Date.now() + 900;
            this.longPressed = false;
            this.start = null;
        },
        move(event) { if (this.start && Math.hypot(event.clientX - this.start.x, event.clientY - this.start.y) > 10) this.cancelPress(); },
        toggle() { if (this.disabled || Date.now() < this.blockedUntil) return; this.closePicker(); this.$emit('toggle'); },
        async openPicker(focus = false) {
            clearTimeout(this.hoverTimer); this.cancelClose();
            if (this.disabled) return;
            const rect = this.$refs.anchor.getBoundingClientRect();
            const width = Math.min(280, window.innerWidth - 16);
            this.position = { width: width + 'px', left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)) + 'px',
                top: (rect.top >= 90 ? rect.top - 84 : rect.bottom + 8) + 'px' };
            this.open = true;
            await this.$nextTick();
            if (focus) this.$refs.menu?.querySelector('button')?.focus();
        },
        closePicker() { clearTimeout(this.hoverTimer); this.cancelPress(); this.cancelClose(); this.open = false; },
        choose(item) { this.closePicker(); this.$refs.trigger.focus(); this.$emit('select', item); },
        outside(event) { if (!this.$refs.anchor.contains(event.target) && !this.$refs.menu?.contains(event.target)) this.closePicker(); },
        scroll(event) { if (!this.$refs.menu?.contains(event.target)) this.closePicker(); },
        navigate(event) {
            const buttons = [...this.$refs.menu.querySelectorAll('button')];
            const index = buttons.indexOf(document.activeElement);
            if (event.key === 'Escape') { event.preventDefault(); this.closePicker(); this.$refs.trigger.focus(); }
            if (['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
                event.preventDefault();
                const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1
                    : (index + (['ArrowRight', 'ArrowDown'].includes(event.key) ? 1 : -1) + buttons.length) % buttons.length;
                buttons[next].focus();
            }
        }
    }
};
</script>
<style>
.social-reaction-control { display:flex;position:relative;min-width:0; }
.social-reaction-trigger { flex:1;min-width:0;touch-action:pan-y;user-select:none; }
.social-reaction-more { flex:0 0 28px;padding-inline:4px; }
.social-reaction-emoji { font-size:21px;line-height:1; }
.social-reaction-picker { position:fixed;z-index:1100;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px;padding:8px;background:#fff;border:1px solid #d3ded6;border-radius:18px;box-shadow:0 8px 28px #163c2d30; }
.social-reaction-picker button { display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:60px;min-width:0;border-radius:12px;color:#364c40; }
.social-reaction-picker button span { font-size:28px;line-height:1.25;transition:transform .12s; }
.social-reaction-picker button small { font-size:11px;white-space:nowrap; }
.social-reaction-picker button:hover,.social-reaction-picker button[aria-checked=true] { background:#eef3eb; }
.social-reaction-picker button:hover span { transform:scale(1.15); }
.social-reaction-picker button:focus-visible { outline:3px solid #8db89c;outline-offset:1px; }
@media(prefers-reduced-motion:reduce){.social-reaction-picker button span{transition:none;}}
</style>

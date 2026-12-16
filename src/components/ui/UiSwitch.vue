<script setup lang="ts">
// The app's on/off switch: a pill track with a round knob that slides across,
// its label beside it (like daisyUI's toggle, the user's pick). A real checkbox
// with role="switch", so the label, keyboard (Space) and screen readers work.
// Off: the knob in the muted colour on the matte fill. On: the track takes the
// main-action fill and the knob its text colour. Tokens only, so every look applies.
defineProps<{ modelValue: boolean; label: string; title?: string }>()
const emit = defineEmits<{ (e: 'update:modelValue', v: boolean): void }>()
</script>

<template>
  <label class="ui-switch" :title="title">
    <input
      type="checkbox"
      role="switch"
      :checked="modelValue"
      :aria-checked="modelValue"
      @change="emit('update:modelValue', ($event.target as HTMLInputElement).checked)"
    />
    <span class="text">{{ label }}</span>
  </label>
</template>

<style scoped>
.ui-switch {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.2rem 0.2rem;
  font-size: 0.8rem;
  color: var(--btn-text, var(--text));
  white-space: nowrap;
  cursor: pointer;
  user-select: none;
}
input {
  --size: 1rem; /* the knob */
  --pad: 2px;
  -webkit-appearance: none;
  appearance: none;
  flex: none;
  position: relative;
  width: calc(var(--size) * 2 + var(--pad) * 2);
  height: calc(var(--size) + var(--pad) * 2);
  margin: 0;
  border: 1px solid var(--btn-border);
  border-radius: 999px;
  background: var(--btn-bg);
  cursor: pointer;
  transition:
    background-color 0.18s ease,
    border-color 0.18s ease;
}
/* The knob. */
input::before {
  content: '';
  position: absolute;
  top: calc(var(--pad) - 1px);
  left: calc(var(--pad) - 1px);
  width: var(--size);
  height: var(--size);
  border-radius: 50%;
  background: var(--text-muted);
  transition:
    transform 0.18s ease,
    background-color 0.18s ease;
}
input:checked {
  background: var(--btn-primary-bg);
  border-color: var(--btn-primary-bg);
}
input:checked::before {
  background: var(--btn-primary-text);
  transform: translateX(var(--size));
}
.ui-switch:hover input:not(:checked) {
  border-color: var(--btn-border-hover, var(--btn-border));
}
.ui-switch:hover input:checked {
  background: var(--btn-primary-hover, var(--btn-primary-bg));
  border-color: var(--btn-primary-hover, var(--btn-primary-bg));
}
input:focus-visible {
  outline: 2px solid var(--accent-blue);
  outline-offset: 2px;
}
@media (prefers-reduced-motion: reduce) {
  input,
  input::before {
    transition: none;
  }
}
</style>

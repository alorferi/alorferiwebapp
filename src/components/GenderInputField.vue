<template>
    <fieldset class="gender-field" :aria-invalid="hasError ? 'true' : undefined" :aria-describedby="hasError ? name + '-error' : undefined">
        <legend>{{ label }}</legend>
        <div class="gender-options">
            <label v-for="option in [{ value: 'm', label: 'male' }, { value: 'f', label: 'female' }, { value: 'o', label: 'other' }]" :key="option.value" class="gender-choice" :class="{ selected: value === option.value }">
                <input v-model="value" type="radio" :name="name" :value="option.value" @change="updateField" />{{ $t(option.label) }}
            </label>
        </div>
        <p v-if="hasError" :id="name + '-error'" class="text-danger text-sm">{{ errorMessage() }}</p>
    </fieldset>
</template>
<script>
export default {
  emits: ["update:field"],
  name: "GenderInputField",
  props: ["name", "label", "placeholder", "errors", "data", "initval"],
  async mounted() {},
  data: function () {
    return {
      value: this.initval
    };
  },
  computed: {
    hasError: function () {
      return this.errors && this.errors[this.name] && this.errors[this.name].length > 0;
    }
  },
  methods: {
    updateField: function () {
      this.clearErrors(this.name);
      this.$emit("update:field", this.value);
    },
    errorMessage: function () {
      if (this.hasError) {
        return this.errors[this.name][0];
      }
    },
    clearErrors: function () {
      if (this.hasError) {
        this.errors[this.name] = null;
      }
    },
    errorClassObject: function () {
      return {
        "error-field": this.hasError
      };
    }
  },
  watch: {
    data: {
      // the callback will be called immediately after the start of the observation
      immediate: true,
      handler(newVal, oldVal) {
        if (newVal != oldVal) {
          this.value = newVal;
        }
      }
    }
  }
};
</script>

<style scoped>
.gender-field { min-width: 0; border: 0; padding: 0; margin: 0; }
.gender-field legend { font-size: 14px; font-weight: 600; margin-bottom: 8px; float: none; width: auto; }
.gender-options { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
.gender-choice { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 46px; border: 1px solid #d4ded7; border-radius: 9px; padding: 8px 5px; font-size: 13px; cursor: pointer; background: white; }
.gender-choice.selected { background: #edf5ee; border-color: #43775d; }
.gender-choice input { accent-color: #215c49; }

@reference "@/styles/tailwind.css";

.error-field {
    @apply border border-danger border-t-0 border-l-0 border-r-0;
}
</style>

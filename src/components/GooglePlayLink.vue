<template>
    <a class="google-play-link" :href="companyLinks.googlePlay" target="_blank" rel="noopener noreferrer">
        <i class="fa-brands fa-google-play" aria-hidden="true"></i>
        <span>{{ $t("get_on_google_play") }}</span>
    </a>
</template>

<script setup>
import { companyLinks } from "@/config/company";
</script>

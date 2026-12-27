const mongoose = require("mongoose");

const SETTINGS_KEY = "site_settings";

const navigationItemSchema = new mongoose.Schema(
    {
        label: { type: String, trim: true, default: "" },
        href: { type: String, trim: true, default: "" },
        visible: { type: Boolean, default: true },
        order: { type: Number, default: 0 },
    },
    { _id: false }
);

const footerLinkSchema = new mongoose.Schema(
    {
        label: { type: String, trim: true, default: "" },
        href: { type: String, trim: true, default: "" },
        visible: { type: Boolean, default: true },
        order: { type: Number, default: 0 },
    },
    { _id: false }
);

const footerColumnSchema = new mongoose.Schema(
    {
        title: { type: String, trim: true, default: "" },
        order: { type: Number, default: 0 },
        links: { type: [footerLinkSchema], default: [] },
    },
    { _id: false }
);

const socialLinkSchema = new mongoose.Schema(
    {
        platform: { type: String, trim: true, default: "" },
        label: { type: String, trim: true, default: "" },
        url: { type: String, trim: true, default: "" },
        visible: { type: Boolean, default: false },
        order: { type: Number, default: 0 },
    },
    { _id: false }
);

const siteSettingSchema = new mongoose.Schema(
    {
        key: {
            type: String,
            required: true,
            unique: true,
            default: SETTINGS_KEY,
            immutable: true,
            trim: true,
        },
        general: {
            site_name: { type: String, trim: true, default: "FOODWAYS" },
            descriptor: { type: String, trim: true, default: "An Independent Food Journal" },
            tagline: { type: String, trim: true, default: "Stories behind what we eat." },
            contact_email: { type: String, trim: true, default: "" },
        },
        navigation: {
            header_items: { type: [navigationItemSchema], default: [] },
            cta_label: { type: String, trim: true, default: "Submit a recipe" },
            cta_href: { type: String, trim: true, default: "/submit" },
            cta_visible: { type: Boolean, default: true },
        },
        footer: {
            description: {
                type: String,
                trim: true,
                default: "Stories behind what we eat. A global food journal with Nigeria at the centre of its attention.",
            },
            columns: { type: [footerColumnSchema], default: [] },
            copyright_text: { type: String, trim: true, default: "FOODWAYS. All rights reserved." },
            show_year: { type: Boolean, default: true },
        },
        homepage: {
            hero_kicker: { type: String, trim: true, default: "An Independent Food Journal" },
            hero_title: { type: String, trim: true, default: "Stories behind what we eat." },
            hero_description: {
                type: String,
                trim: true,
                default: "FOODWAYS is a global food publication following dishes, ingredients and the people who carry them - with Nigeria at the centre of its attention.",
            },
            primary_cta_label: { type: String, trim: true, default: "Enter the journal" },
            primary_cta_href: { type: String, trim: true, default: "#journal" },
            secondary_cta_label: { type: String, trim: true, default: "Browse recipes" },
            secondary_cta_href: { type: String, trim: true, default: "/explore" },
            newsletter_kicker: { type: String, trim: true, default: "The Dispatch" },
            newsletter_title: { type: String, trim: true, default: "A letter from the journal." },
            newsletter_description: {
                type: String,
                trim: true,
                default: "Occasional notes on food, place and the people who keep both alive.",
            },
        },
        social: {
            links: { type: [socialLinkSchema], default: [] },
        },
        seo: {
            default_title: { type: String, trim: true, default: "FOODWAYS | An Independent Food Journal" },
            title_template: { type: String, trim: true, default: "%s | FOODWAYS" },
            default_description: {
                type: String,
                trim: true,
                default: "Stories behind what we eat. FOODWAYS is a global food journal covering food history, culinary cultures, ingredients, people, food systems and recipes, with Nigeria at the centre of its attention.",
            },
            default_og_image: { type: String, trim: true, default: "/images/foodways-og-image.jpg" },
        },
        newsletter: {
            enabled: { type: Boolean, default: true },
            headline: { type: String, trim: true, default: "A letter from the journal." },
            description: {
                type: String,
                trim: true,
                default: "Occasional notes on food, place and the people who keep both alive.",
            },
            cta_label: { type: String, trim: true, default: "Subscribe" },
            success_message: { type: String, trim: true, default: "Successfully subscribed!" },
        },
    },
    {
        collection: "site_settings",
        timestamps: { createdAt: "created_at", updatedAt: "updated_at" },
        minimize: false,
    }
);

siteSettingSchema.statics.SETTINGS_KEY = SETTINGS_KEY;

module.exports =
    mongoose.models.SiteSetting ||
    mongoose.model("SiteSetting", siteSettingSchema);

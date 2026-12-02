import type { MetadataRoute } from "next";

const siteUrl = "https://www.daim-post.online";

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  return [
    { url: siteUrl + "/", lastModified, changeFrequency: "weekly", priority: 1 },
    { url: siteUrl + "/shop", lastModified, changeFrequency: "daily", priority: 0.95 },
    { url: siteUrl + "/privacy", lastModified, changeFrequency: "yearly", priority: 0.4 },
    { url: siteUrl + "/delete-account", lastModified, changeFrequency: "yearly", priority: 0.4 },
    { url: siteUrl + "/support", lastModified, changeFrequency: "yearly", priority: 0.5 },
  ];
}

import "server-only";
import { graph } from "./graph";

/**
 * Meta Marketing API: iklan Click-to-WhatsApp dari brosur yang disetujui bos.
 * Semua objek dibuat berstatus PAUSED; baru tayang (dan memakai anggaran) setelah bos menyetujui lagi.
 */

const env = () => ({
  token: process.env.META_ADS_ACCESS_TOKEN || process.env.META_ACCESS_TOKEN || "",
  account: (process.env.META_AD_ACCOUNT_ID || "").replace(/^act_/, ""),
  pageId: process.env.META_PAGE_ID || "",
  /** Dalam mata uang akun iklan; untuk IDR = rupiah */
  dailyBudget: Math.round(Number(process.env.META_ADS_DAILY_BUDGET) || 50_000),
  whatsappNumber: (process.env.META_ADS_WHATSAPP_NUMBER || "").replace(/\D/g, ""),
});

export function adsEnabled() {
  const e = env();
  return Boolean(e.token && e.account && e.pageId);
}

export const adsDailyBudget = () => env().dailyBudget;

export type AdCampaign = { campaignId: string; adSetId: string; area: string; url: string };

async function findCity(location: string): Promise<{ key: string; name: string } | undefined> {
  const e = env();
  const res = await graph<{ data?: { key: string; name: string }[] }>("search", {
    token: e.token,
    query: { type: "adgeolocation", location_types: '["city"]', q: location, country_code: "ID", limit: "1" },
  });
  return res.data?.[0];
}

export async function createCampaign(name: string, location: string): Promise<AdCampaign> {
  const e = env();
  const campaign = await graph<{ id: string }>(`act_${e.account}/campaigns`, {
    token: e.token,
    json: {
      name,
      objective: "OUTCOME_ENGAGEMENT",
      status: "PAUSED",
      // Indonesia di luar wilayah wajib kategori khusus (AS, Kanada, Eropa).
      special_ad_categories: [],
      is_adset_budget_sharing_enabled: false,
    },
  });
  const city = await findCity(location).catch(() => undefined);
  const adSet = await graph<{ id: string }>(`act_${e.account}/adsets`, {
    token: e.token,
    json: {
      name: `${name} · WhatsApp`,
      campaign_id: campaign.id,
      status: "PAUSED",
      daily_budget: e.dailyBudget,
      billing_event: "IMPRESSIONS",
      optimization_goal: "CONVERSATIONS",
      bid_strategy: "LOWEST_COST_WITHOUT_CAP",
      destination_type: "WHATSAPP",
      promoted_object: { page_id: e.pageId, ...(e.whatsappNumber && { whatsapp_phone_number: e.whatsappNumber }) },
      targeting: {
        geo_locations: city
          ? { cities: [{ key: city.key, radius: 25, distance_unit: "kilometer" }] }
          : { countries: ["ID"] },
        targeting_automation: { advantage_audience: 0 },
      },
    },
  });
  return {
    campaignId: campaign.id,
    adSetId: adSet.id,
    area: city ? `${city.name} + 25 km` : "seluruh Indonesia",
    url: `https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=${e.account}&selected_campaign_ids=${campaign.id}`,
  };
}

/** Unggah gambar brosur lalu buat satu iklan per variasi teks. Mengembalikan ID iklan. */
export async function createAds(
  adSetId: string,
  opts: { name: string; png: ArrayBuffer; headline: string; description: string; texts: string[]; greeting: string; autofill: string },
): Promise<string[]> {
  const e = env();
  const upload = await graph<{ images?: Record<string, { hash: string }> }>(`act_${e.account}/adimages`, {
    token: e.token,
    form: { bytes: Buffer.from(opts.png).toString("base64") },
  });
  const imageHash = Object.values(upload.images ?? {})[0]?.hash;
  if (!imageHash) throw new Error("Gambar brosur gagal diunggah ke Meta.");

  const adIds: string[] = [];
  for (const [i, text] of opts.texts.entries()) {
    const label = `${opts.name} · variasi ${i + 1}`;
    const creative = await graph<{ id: string }>(`act_${e.account}/adcreatives`, {
      token: e.token,
      json: {
        name: label,
        object_story_spec: {
          page_id: e.pageId,
          link_data: {
            name: opts.headline,
            message: text,
            description: opts.description,
            image_hash: imageHash,
            link: "https://api.whatsapp.com/send",
            page_welcome_message: {
              type: "VISUAL_EDITOR",
              version: 2,
              landing_screen_type: "welcome_message",
              media_type: "text",
              text_format: {
                customer_action_type: "autofill_message",
                message: { text: opts.greeting, autofill_message: { content: opts.autofill } },
              },
            },
            call_to_action: { type: "WHATSAPP_MESSAGE", value: { app_destination: "WHATSAPP" } },
          },
        },
      },
    });
    const ad = await graph<{ id: string }>(`act_${e.account}/ads`, {
      token: e.token,
      json: { name: label, adset_id: adSetId, creative: { creative_id: creative.id }, status: "PAUSED" },
    });
    adIds.push(ad.id);
  }
  return adIds;
}

export async function setStatus(ids: string[], status: "ACTIVE" | "PAUSED") {
  const e = env();
  for (const id of ids) await graph(id, { token: e.token, form: { status } });
}

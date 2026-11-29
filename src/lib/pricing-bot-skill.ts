import type { BotSkillTemplate } from "../../shared/new-bot-defaults";
import pricingSkillMd from "../../skills/ecommerce-pricing/SKILL.md?raw";
import pricingCalcScript from "../../skills/ecommerce-pricing/scripts/pricing-calc.mjs?raw";
import shopeeFeesJson from "../../skills/ecommerce-pricing/data/shopee-fees.json?raw";
import tiktokFeesJson from "../../skills/ecommerce-pricing/data/tiktok-fees.json?raw";

export const ECOMMERCE_PRICING_SKILL: BotSkillTemplate = {
  name: "ecommerce-pricing",
  description:
    "Tính giá bán có lãi, kiểm toán giá Flash Sale/Voucher, tra cứu biểu phí chính thức 3.696 ngành hàng Shopee & TikTok Shop, tính thuế Việt Nam, dự phòng hoàn hàng và Break-Even ROAS bằng công cụ pricing-calc.mjs.",
  warnings: [],
  source: "builtin:ecommerce-pricing",
  text: pricingSkillMd,
  enabled: true,
  files: [
    { path: "scripts/pricing-calc.mjs", content: pricingCalcScript },
    { path: "data/shopee-fees.json", content: shopeeFeesJson },
    { path: "data/tiktok-fees.json", content: tiktokFeesJson },
  ],
};

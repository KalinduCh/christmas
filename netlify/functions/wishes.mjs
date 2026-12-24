import { getStore } from "@netlify/blobs";
import { handleWishes, json } from "../../lib/wishes.mjs";

// Netlify injects the Blobs context automatically for deployed functions.
export const config = { path: "/api/wishes" };
export default async function (request) {
  try {
    const store = getStore({name:"leo-christmas-wishes",consistency:"strong"});
    return await handleWishes(request, store);
  } catch (error) {
    console.error("Wish store unavailable:", error?.message);
    return json({error:"The shared tree is temporarily unavailable. Please try again."},503);
  }
}

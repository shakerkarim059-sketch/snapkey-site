// Read only metadata from the canonical photo rows. Preview files never count as photos.
export async function withAdminPhotoStats(db, events) {
  const result = [];
  for (let i = 0; i < events.length; i += 8) {
    const batch = await Promise.all(events.slice(i, i + 8).map(async (event) => {
      const { count, data, error } = await db
        .from("photos")
        .select("created_at", { count: "exact" })
        .eq("event_id", event.id)
        .order("created_at", { ascending: false, nullsFirst: false })
        .limit(1);
      if (error || !Number.isSafeInteger(count) || count < 0 ||
          !Array.isArray(data) || (count > 0 && data.length !== 1) ||
          (count === 0 && data.length !== 0)) {
        throw new Error("Admin photo statistics could not be loaded");
      }
      return { ...event, photos_count: count, latest_upload_at: data[0]?.created_at ?? null };
    }));
    result.push(...batch);
  }
  return result;
}

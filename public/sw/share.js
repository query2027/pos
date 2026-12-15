self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "POST" || url.origin !== self.location.origin || url.pathname !== "/share-target") return;
  event.respondWith(
    (async () => {
      try {
        const form = await event.request.formData();
        const files = form.getAll("file").filter((f) => f && typeof f === "object" && "type" in f);
        const image = files.find((f) => String(f.type).startsWith("image/"));
        if (image) {
          const cache = await caches.open("pos-share");
          await cache.put(
            "/__shared/payment",
            new Response(image, {
              headers: {
                "content-type": image.type || "image/jpeg",
                "x-file-name": image.name || "shared.jpg",
              },
            }),
          );
        }
        return Response.redirect(image ? "/scan?shared=1" : "/scan", 303);
      } catch {
        return Response.redirect("/scan", 303);
      }
    })(),
  );
});

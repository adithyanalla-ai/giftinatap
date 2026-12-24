-- READ-ONLY. Expected: exactly ONE row: gift-media | public = false | 5242880 | {image/webp,image/jpeg,image/png}
select id, public, file_size_limit, allowed_mime_types from storage.buckets order by id;

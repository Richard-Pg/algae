-- How photos_2026-12-28.txt becomes algae_species.image_credits. Load its rows (without the
-- comments) into a table `photo_rows(ord, l)` first. Only genera without any photo are filled.
CREATE OR REPLACE FUNCTION pg_temp.enc(t text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT replace(replace(replace(replace(replace(replace(t,'%','%25'),':','%3A'),'/','%2F'),'?','%3F'),'=','%3D'),'&','%26') $$;

-- A figure through the wsrv.nl image proxy, cropped when a box is given.
CREATE OR REPLACE FUNCTION pg_temp.fig(u text, c text, w int) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT 'https://wsrv.nl/?url=' || pg_temp.enc(CASE
      WHEN u LIKE 'plos:%' THEN 'https://journals.plos.org/plosone/article/figure/image?size=large&id=10.1371/journal.' || substr(u,6)
      WHEN u LIKE 'mdpi:%' THEN 'https://www.mdpi.com/' || regexp_replace(substr(u,6), '^([^/]+/[^/]+)/(.+)$', '\1/article_deploy/html/images/')
                                || split_part(u,'/',2) || '-' || split_part(u,'/',3) || '.png'
      ELSE u END)
    || CASE WHEN c <> '' THEN format('&cx=%s&cy=%s&cw=%s&ch=%s&precrop', split_part(c,',',1), split_part(c,',',2), split_part(c,',',3), split_part(c,',',4)) ELSE '' END
    || '&we&output=webp&w=' || w $$;

WITH r AS (SELECT ord, string_to_array(l,'|') a FROM photo_rows),
j AS (SELECT ord, a[2] g, jsonb_strip_nulls(CASE a[1]
  WHEN 'N' THEN jsonb_build_object(
    'url', 'https://nordicmicroalgae.org/media/l/'||a[3]||'.webp', 'thumb', 'https://nordicmicroalgae.org/media/m/'||a[3]||'.webp',
    'creator', a[5], 'license', 'CC BY-ND 3.0', 'source', 'Nordic Microalgae',
    'source_url', 'https://nordicmicroalgae.org/taxon/'||a[4]||'/', 'fit', 'contain')
  WHEN 'I' THEN jsonb_build_object(
    'url', 'https://inaturalist-open-data.s3.amazonaws.com/photos/'||split_part(a[3],'.',1)||'/large.'||split_part(a[3],'.',2),
    'thumb', 'https://inaturalist-open-data.s3.amazonaws.com/photos/'||split_part(a[3],'.',1)||'/medium.'||split_part(a[3],'.',2),
    'creator', a[4], 'license', a[5], 'source', 'iNaturalist',
    'source_url', CASE WHEN a[6]='' THEN 'https://www.inaturalist.org/photos/'||split_part(a[3],'.',1) ELSE 'https://www.inaturalist.org/observations/'||a[6] END)
  WHEN 'C' THEN jsonb_build_object(
    'url', 'https://upload.wikimedia.org/wikipedia/commons/'||a[3],
    'thumb', CASE WHEN a[4]='' THEN 'https://upload.wikimedia.org/wikipedia/commons/'||a[3]
                  ELSE 'https://thumb.wikimedia.org/wikipedia/commons/thumb/'||a[3]||'/'||a[4]||'px-'||split_part(a[3],'/',3) END,
    'creator', a[5], 'license', a[6], 'source', 'Wikimedia Commons',
    'source_url', 'https://commons.wikimedia.org/wiki/File:'||split_part(a[3],'/',3),
    'fit', CASE WHEN a[7]='1' THEN 'contain' END, 'note', nullif(a[8],''))
  WHEN 'K' THEN jsonb_build_object(
    'url', pg_temp.fig(a[3],a[4],1400), 'thumb', pg_temp.fig(a[3],a[4],640),
    'creator', a[5], 'license', a[6], 'source', a[7], 'source_url', a[8], 'fit', 'contain', 'note', nullif(a[9],''))
  WHEN 'X' THEN jsonb_build_object('url', a[3], 'thumb', a[3], 'creator', a[4], 'license', a[5], 'source', a[6], 'source_url', a[7], 'fit', 'contain')
END) v FROM r),
q AS (SELECT g, jsonb_agg(v ORDER BY ord) v FROM j GROUP BY g)
UPDATE public.algae_species s SET image_credits = q.v, updated_at = now()
FROM q WHERE s.genus = q.g AND coalesce(jsonb_array_length(s.image_credits),0) = 0 AND coalesce(cardinality(s.reference_images),0) = 0;

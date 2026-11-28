-- Initial reusable content supplied by the product specification.
-- Character concepts are illustrative and are not assigned to any quest.
insert into public.characteristics (characteristic_key, display_order) values
  ('creativity', 1), ('cooperation', 2), ('courage', 3),
  ('empathy', 4), ('entrepreneurship', 5), ('resourcefulness', 6);

insert into public.characteristic_translations (characteristic_id, language_code, name, description)
select c.id, 'nl', v.name, v.description
from (values
  ('creativity', 'Creativiteit', 'Nieuwe mogelijkheden bedenken.'),
  ('cooperation', 'Samenwerking', 'Samen overleggen en handelen.'),
  ('courage', 'Moed', 'Een keuze durven maken.'),
  ('empathy', 'Empathie', 'Rekening houden met anderen.'),
  ('entrepreneurship', 'Ondernemerschap', 'Kansen zien en initiatief nemen.'),
  ('resourcefulness', 'Vindingrijkheid', 'Slim omgaan met wat beschikbaar is.')
) as v(characteristic_key, name, description)
join public.characteristics c using (characteristic_key);

insert into public.profile_characters (character_key) values
  ('resourceful-farmer'), ('caring-milkmaid'), ('inventive-blacksmith'), ('clever-market-trader');

insert into public.profile_character_versions (
  profile_character_id, version_number, status, is_fallback
)
select p.id, 1, 'draft', p.character_key = 'resourceful-farmer'
from public.profile_characters p;

insert into public.profile_character_translations (profile_character_version_id, language_code, title, description)
select v.id, 'nl', x.title,
  'Illustratief startconcept uit de productspecificatie; laat de museumredactie de historische formulering beoordelen.'
from public.profile_character_versions v
join public.profile_characters p on p.id = v.profile_character_id
join (values
  ('resourceful-farmer', 'De vindingrijke boer'),
  ('caring-milkmaid', 'De zorgzame melkmeid'),
  ('inventive-blacksmith', 'De inventieve smid'),
  ('clever-market-trader', 'De slimme marktkoopman')
) as x(character_key, title) using (character_key);

update public.profile_character_versions v
set status = 'published', published_at = now()
from public.profile_characters p
where p.id = v.profile_character_id and v.version_number = 1;

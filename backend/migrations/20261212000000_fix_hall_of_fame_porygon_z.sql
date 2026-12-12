UPDATE teams
SET hall_of_fame_team = (
    SELECT jsonb_agg(
        CASE WHEN mon->>'name' = 'Porygon' AND mon->>'icon' = 'porygon-z'
            THEN jsonb_set(mon, '{name}', '"Porygon-Z"')
            ELSE mon
        END ORDER BY position
    )
    FROM jsonb_array_elements(hall_of_fame_team) WITH ORDINALITY AS entry(mon, position)
)
WHERE hall_of_fame_team @> '[{"name":"Porygon","icon":"porygon-z"}]'::jsonb;

/*
# Revert: les clients reviennent au commercial commercial3@ivopack-ci.com

Le compte utilisé par Armand est commercial3@ivopack-ci.com (cd2602b7),
lié au commercial a6fa92cb. On transfère les clients vers ce commercial
et on supprime l'entrée créée par erreur pour boga@gmail.com.
*/

-- 1. Transférer les clients vers le commercial d'origine (commercial3)
UPDATE clients
SET commercial_id = 'a6fa92cb-0384-44a2-ae5a-eab7ae25bacc'
WHERE commercial_id = 'e9c46bc0-b78d-4092-8e9c-3b1806b9c069';

-- 2. Supprimer l'entrée commercial créée pour boga@gmail.com
DELETE FROM commercials
WHERE auth_user_id = 'd8463bd3-49f3-4ee4-8bd5-282631d24951';

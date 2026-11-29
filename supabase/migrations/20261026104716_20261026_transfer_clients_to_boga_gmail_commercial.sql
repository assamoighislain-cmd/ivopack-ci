/*
# Fix: Transférer les clients vers le nouveau commercial lié à boga@gmail.com

Les 419 clients de YOHORE Boga Armand sont liés à l'ancien commercial (a6fa92cb)
qui correspond au compte commercial3@ivopack-ci.com.
On les transfère vers le nouveau commercial (e9c46bc0) lié à boga@gmail.com
pour qu'Armand puisse voir ses clients et créer des commandes avec ce compte.
*/

UPDATE clients
SET commercial_id = 'e9c46bc0-b78d-4092-8e9c-3b1806b9c069'
WHERE commercial_id = 'a6fa92cb-0384-44a2-ae5a-eab7ae25bacc';

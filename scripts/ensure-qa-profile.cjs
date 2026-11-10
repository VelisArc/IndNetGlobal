const { execSync } = require('child_process');
const fs = require('fs');

const sql = `
UPDATE iam_users 
SET phone = COALESCE(NULLIF(phone, ''), '+919876543210'),
    address_line = COALESCE(NULLIF(address_line, ''), '123 Industrial Area Phase 2'),
    city = COALESCE(NULLIF(city, ''), 'Mumbai'),
    country = COALESCE(NULLIF(country, ''), 'India')
WHERE email = 'gamermanoj1432@gmail.com';
`;

fs.writeFileSync('/tmp/update-profile.sql', sql);
execSync('sudo -u postgres psql -d indnetglobal -f /tmp/update-profile.sql');
console.log('Profile updated successfully.');

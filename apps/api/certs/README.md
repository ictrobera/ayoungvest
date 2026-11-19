# Database certificates (D-386)

`supabase-ca.crt` is Supabase's **public** root certificate (Database → Settings → SSL
Configuration → Download certificate). It is not a secret. The API trusts it through
`NODE_EXTRA_CA_CERTS` (render.yaml), so every connection to the database verifies the server's
certificate. Replace the file if Supabase rotates its CA.

-- Link fulfilled material requests to their delivery slip
ALTER TABLE material_requests
  ADD COLUMN delivery_slip_id UUID REFERENCES delivery_slips(id) ON DELETE SET NULL;

CREATE INDEX idx_material_requests_delivery_slip_id ON material_requests(delivery_slip_id);

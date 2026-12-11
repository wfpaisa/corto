use crate::core::rotation::Rotation;

use crate::core::size::Size;

#[derive(Debug)]
pub struct PartType {
    id: usize,
    width: u64,
    height: u64,
    fixed_rotation: Option<Rotation>,
    rotation_by_sheet: Vec<Option<Rotation>>,
    size: Size,
    rotated_size: Size,
}

impl PartType {
    pub fn new(id: usize, width: u64, height: u64, fixed_rotation: Option<Rotation>) -> PartType {
        PartType {
            id,
            width,
            height,
            fixed_rotation,
            rotation_by_sheet: Vec::new(),
            size: Size::new(width, height),
            rotated_size: Size::new(height, width),
        }
    }

    pub fn id(&self) -> usize {
        self.id
    }

    pub fn width(&self) -> u64 {
        self.width
    }

    pub fn height(&self) -> u64 {
        self.height
    }

    pub fn fixed_rotation(&self) -> Option<Rotation> {
        self.fixed_rotation
    }

    pub fn with_sheet_rotations(mut self, rotations: Vec<Option<Rotation>>) -> Self {
        self.rotation_by_sheet = rotations;
        self
    }

    pub fn rotation_for_sheet(&self, sheet_id: usize) -> Option<Rotation> {
        self.fixed_rotation.or_else(|| self.rotation_by_sheet.get(sheet_id).copied().flatten())
    }

    pub fn size(&self) -> &Size {
        &self.size
    }

    pub fn rotated_size(&self) -> &Size {
        &self.rotated_size
    }

    pub fn area(&self) -> u64 {
        self.size.area()
    }
}

impl PartialEq for PartType {
    fn eq(&self, other: &PartType) -> bool {
        self.id == other.id
    }
}

impl Eq for PartType {}

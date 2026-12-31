// A stand-in for the document mirror: 2,000 instances, as in the House model, and one selection.
export const rows = Array.from({ length: 2000 }, (_, i) => ({ id: 'i' + i, name: 'Post ' + i }));
export const info = (sel) => [['Width', '5\' 0"'], ['Depth', '6\' 0"'], ['Height', '10\' 0"'], ['Copies', '4'], ['Volume', '300 ft3'], ['Picked', sel]];

use std::{collections::BTreeMap, sync::OnceLock};

/// Independent reference: branch over every insertion, counting duplicate
/// paths. The sixth activation is appended by the song evaluator.
pub fn skill_orders() -> &'static [([usize; 5], u16)] {
    type Distribution = Vec<([usize; 5], u16)>;
    static ORDERS: OnceLock<Distribution> = OnceLock::new();
    fn visit(step: usize, mut seats: Vec<usize>, counts: &mut BTreeMap<[usize; 5], u16>) {
        if step == 5 {
            *counts.entry(seats.try_into().unwrap()).or_default() += 1;
            return;
        }
        let seat = seats.remove(step);
        for insertion in 0..4 {
            let mut next = seats.clone();
            next.insert(insertion, seat);
            visit(step + 1, next, counts);
        }
    }
    ORDERS.get_or_init(|| {
        let mut counts = BTreeMap::new();
        visit(0, (0..5).collect(), &mut counts);
        counts.into_iter().collect()
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn reachable_orders_and_path_mass() {
        let orders = skill_orders();
        assert_eq!(orders.len(), 96);
        assert!(orders.windows(2).all(|w| w[0].0 < w[1].0));
        let mut rows = [[0_u16; 5]; 5];
        for &(order, weight) in orders {
            let mut ids = order;
            ids.sort_unstable();
            assert_eq!(ids, [0, 1, 2, 3, 4]);
            assert!((4..=19).contains(&weight));
            for (slot, id) in order.into_iter().enumerate() {
                rows[slot][id] += weight;
            }
        }
        assert_eq!(
            rows,
            [
                [192, 291, 144, 141, 256],
                [192, 243, 176, 157, 256],
                [192, 198, 200, 178, 256],
                [192, 156, 216, 204, 256],
                [256, 136, 288, 344, 0]
            ]
        );
    }
}
